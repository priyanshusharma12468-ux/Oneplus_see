import crypto from 'node:crypto';
import { orchestrator } from '../orchestrator/orchestrator.js';
import { eventBus } from '../services/eventBus.service.js';
import { downloadScanImageBuffer } from '../services/storage.service.js';
import { dbService } from '../services/supabaseDb.service.js';
import { ApiError } from '../utils/apiError.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const aiController = {
  async chat(req, res, next) {
    try {
      const userId = req.user.id;
      const { conversationId, scanId, message } = req.body;

      let conversation;
      if (conversationId) {
        conversation = await dbService.getConversation(userId, conversationId);
      } else {
        conversation = await dbService.createConversation({
          userId,
          scanId: scanId || null,
          title: message.slice(0, 60),
        });
      }

      const existingMessages = await dbService.listMessages(userId, conversation.id);
      const effectiveScanId = scanId || conversation.scan_id;

      let scanContext = null;
      let image = null;
      if (effectiveScanId) {
        const scan = await dbService.getScanById(userId, effectiveScanId);
        const latestResult = Array.isArray(scan.scan_results) ? scan.scan_results[0] : null;
        if (latestResult) {
          scanContext = {
            scanId: scan.id,
            title: latestResult.title,
            category: latestResult.category,
            summary: latestResult.summary,
            details: latestResult.details || [],
          };
        }
        // Attach image bytes on the first turn of a scan-linked chat so visual follow-ups stay grounded
        if (existingMessages.length === 0 && scan.storage_path) {
          try {
            const buffer = await downloadScanImageBuffer(userId, scan.storage_path);
            image = { buffer, mimeType: scan.mime_type };
          } catch {
            image = null;
          }
        }
      }

      const userMessage = await dbService.createMessage({
        conversationId: conversation.id,
        userId,
        role: 'user',
        content: message,
        attachmentScanId: effectiveScanId || null,
      });

      const history = existingMessages.slice(-12).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const { reply, suggestedQuestions, logEntry } = await orchestrator.runChat({
        userId,
        conversationId: conversation.id,
        scanContext,
        history,
        message,
        image,
      });

      const assistantMessage = await dbService.createMessage({
        conversationId: conversation.id,
        userId,
        role: 'assistant',
        content: reply,
        attachmentScanId: effectiveScanId || null,
        metadata: { suggestedQuestions },
      });

      await dbService.createAgentLogs([logEntry]);

      return sendSuccess(res, {
        conversationId: conversation.id,
        userMessage,
        assistantMessage,
        suggestedQuestions,
      });
    } catch (err) {
      return next(err);
    }
  },

  async listConversations(req, res, next) {
    try {
      const conversations = await dbService.listConversations(req.user.id);
      return sendSuccess(res, { conversations });
    } catch (err) {
      return next(err);
    }
  },

  async getConversationMessages(req, res, next) {
    try {
      const conversation = await dbService.getConversation(req.user.id, req.params.id);
      const messages = await dbService.listMessages(req.user.id, conversation.id);
      return sendSuccess(res, { conversation, messages });
    } catch (err) {
      return next(err);
    }
  },

  async runAgents(req, res, next) {
    try {
      const userId = req.user.id;
      const { scanId, prompt, agents } = req.body;

      if (!scanId) {
        throw new ApiError(400, 'SCAN_ID_REQUIRED', 'A valid scanId is required to run agents.');
      }

      const scan = await dbService.getScanById(userId, scanId);
      const buffer = await downloadScanImageBuffer(userId, scan.storage_path);
      const jobId = crypto.randomUUID();
      eventBus.createJob({ jobId, userId, scanId });

      const { result, logs } = await orchestrator.analyzeImage({
        scanId,
        userId,
        jobId,
        image: { buffer, mimeType: scan.mime_type },
        prompt,
        explicitAgents: agents || null,
      });

      await dbService.createScanResult({
        scanId,
        userId,
        category: result.category,
        title: result.title,
        summary: result.summary,
        details: result.details,
        agentsUsed: result.agentsUsed,
        suggestedQuestions: result.suggestedQuestions,
        confidence: result.confidence,
        sources: result.sources,
      });

      if (logs.length) {
        await dbService.createAgentLogs(logs);
      }

      return sendSuccess(res, { jobId, ...result });
    } catch (err) {
      return next(err);
    }
  },

  async getAgentStatus(req, res, next) {
    try {
      const { jobId, scanId } = req.query;
      if (jobId) {
        const job = eventBus.getJob(jobId, req.user.id);
        if (!job) {
          throw new ApiError(404, 'JOB_NOT_FOUND', 'Execution job not found.');
        }
        return sendSuccess(res, { job });
      }

      const activeJobs = eventBus.getRecentJobsForUser(req.user.id, 10);
      let persistedLogs = [];
      try {
        persistedLogs = await dbService.listAgentLogs(req.user.id, { scanId, limit: 25 });
      } catch {
        persistedLogs = [];
      }

      return sendSuccess(res, {
        jobs: activeJobs,
        logs: persistedLogs,
      });
    } catch (err) {
      return next(err);
    }
  },

  streamJobEvents(req, res, next) {
    const { jobId } = req.params;
    const job = eventBus.getJob(jobId, req.user.id);
    if (!job) {
      return next(new ApiError(404, 'JOB_NOT_FOUND', 'Execution job not found.'));
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event, data) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    for (const evt of job.events) {
      writeEvent('stage', evt);
    }

    if (job.status === 'completed' || job.status === 'failed') {
      writeEvent('done', { status: job.status });
      res.end();
      return;
    }

    const unsubscribe = eventBus.subscribe(jobId, (evt) => {
      writeEvent(evt.type, evt.payload);
      if (evt.type === 'result' || evt.type === 'error') {
        res.end();
      }
    });

    req.on('close', () => {
      unsubscribe();
    });
  },
};
