// DB-bypass mode: no Supabase storage or DB — image is kept in-memory for analysis.
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { orchestrator } from '../orchestrator/orchestrator.js';
import { eventBus } from '../services/eventBus.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { validateUploadedImage } from '../utils/imageValidation.js';

// In-memory scan store (session only — resets on server restart)
const scanStore = new Map();

export const scanController = {
  async createScan(req, res, next) {
    const wantsStream =
      req.query.stream === 'true' ||
      (req.headers.accept && req.headers.accept.includes('text/event-stream'));

    const jobId = req.headers['x-job-id'] || crypto.randomUUID();
    const userId = req.user?.id || 'anonymous';
    const scanId = crypto.randomUUID();
    let unsubscribe = null;

    try {
      const validatedFile = validateUploadedImage(req.file, config.MAX_UPLOAD_BYTES);

      if (wantsStream) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();

        const writeEvent = (event, data) => {
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        eventBus.createJob({ jobId, userId, scanId });
        unsubscribe = eventBus.subscribe(jobId, (evt) => {
          writeEvent(evt.type, evt.payload);
        });
        writeEvent('init', { jobId, scanId });
      } else {
        eventBus.createJob({ jobId, userId, scanId });
      }

      // Run Gemini multi-agent analysis directly on the uploaded buffer
      const { result, intent, logs } = await orchestrator.analyzeImage({
        scanId,
        userId,
        jobId,
        image: {
          buffer: req.file.buffer,
          mimeType: validatedFile.mimeType,
        },
        prompt: req.body.prompt,
        mode: req.body.mode,
      });

      // Store result in-memory so /api/scans/:id still works in this session
      const scanRecord = {
        id: scanId,
        jobId,
        userId,
        status: 'completed',
        intent,
        prompt: req.body.prompt || null,
        mimeType: validatedFile.mimeType,
        fileSize: validatedFile.size,
        // Store base64 so we can serve the image back without Supabase Storage
        imageData: `data:${validatedFile.mimeType};base64,${req.file.buffer.toString('base64')}`,
        createdAt: new Date().toISOString(),
        result,
        logs,
      };
      scanStore.set(scanId, scanRecord);

      const responsePayload = {
        ...result,
        scanId,
        jobId,
        imageUrl: scanRecord.imageData,
        createdAt: scanRecord.createdAt,
      };

      if (wantsStream) {
        res.write(`event: complete\ndata: ${JSON.stringify(responsePayload)}\n\n`);
        res.end();
        return;
      }

      return res.status(201).json(responsePayload);
    } catch (err) {
      eventBus.failJob(jobId, err);

      if (wantsStream && res.headersSent) {
        res.write(
          `event: error\ndata: ${JSON.stringify({
            success: false,
            error: {
              code: err.code || 'SCAN_FAILED',
              message: err.message || 'Scan analysis failed.',
            },
          })}\n\n`
        );
        res.end();
        return;
      }
      return next(err);
    } finally {
      if (unsubscribe) unsubscribe();
    }
  },

  async listScans(req, res, next) {
    try {
      const userId = req.user.id;
      const scans = [...scanStore.values()]
        .filter((s) => s.userId === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((s) => ({
          id: s.id,
          scanId: s.id,
          status: s.status,
          intent: s.intent,
          prompt: s.prompt,
          mimeType: s.mimeType,
          fileSize: s.fileSize,
          imageUrl: s.imageData,
          createdAt: s.createdAt,
          category: s.result?.category || 'general',
          title: s.result?.title || 'Scan',
          summary: s.result?.summary || '',
          details: s.result?.details || [],
          agentsUsed: s.result?.agentsUsed || [],
          suggestedQuestions: s.result?.suggestedQuestions || [],
          confidence: s.result?.confidence ?? null,
          sources: s.result?.sources || [],
        }));

      return sendSuccess(res, { scans });
    } catch (err) {
      return next(err);
    }
  },

  async getScan(req, res, next) {
    try {
      const record = scanStore.get(req.params.id);
      if (!record || record.userId !== req.user.id) {
        return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Scan not found.' } });
      }
      return sendSuccess(res, {
        scan: {
          id: record.id,
          scanId: record.id,
          status: record.status,
          intent: record.intent,
          prompt: record.prompt,
          mimeType: record.mimeType,
          fileSize: record.fileSize,
          imageUrl: record.imageData,
          createdAt: record.createdAt,
          category: record.result?.category || 'general',
          title: record.result?.title || 'Scan',
          summary: record.result?.summary || '',
          details: record.result?.details || [],
          agentsUsed: record.result?.agentsUsed || [],
          suggestedQuestions: record.result?.suggestedQuestions || [],
          confidence: record.result?.confidence ?? null,
          sources: record.result?.sources || [],
          agentLogs: record.logs || [],
        },
      });
    } catch (err) {
      return next(err);
    }
  },

  async deleteScan(req, res, next) {
    try {
      scanStore.delete(req.params.id);
      return sendSuccess(res, { deletedId: req.params.id });
    } catch (err) {
      return next(err);
    }
  },
};
