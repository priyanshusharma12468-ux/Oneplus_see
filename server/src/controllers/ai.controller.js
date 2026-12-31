import {focusedObject} from '../../../shared/output.js';
import * as cloud from '../services/cloudLibrary.js';
import {generation,sweep,expires} from '../services/retention.js';
import { usageReport } from '../orchestrator/adaptive.js';
// DB-bypass mode: keeps conversations and messages in memory and sends directly to Gemini ChatAgent.
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { orchestrator } from '../orchestrator/orchestrator.js';
import { getAIProvider } from '../services/aiProvider.service.js';
import { eventBus } from '../services/eventBus.service.js';
import { memoryStore } from '../services/memoryStore.service.js';
import { ApiError } from '../utils/apiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { validateUploadedImage } from '../utils/imageValidation.js';

export const aiController = {
  async translate(req, res, next) {
    try {
      const { text, sourceLanguage = 'auto', targetLanguage = 'Hindi' } = req.body || {};
      if(![sourceLanguage,targetLanguage].every(v=>typeof v==='string'&&/^[\p{L}][\p{L} ()-]{0,47}$/u.test(v))){
        throw new ApiError(400,'LANGUAGE','Choose a supported language.');
      }
      if (!text || typeof text !== 'string' || !text.trim()) {
        throw new ApiError(400, 'TEXT_REQUIRED', 'Provide text to translate.');
      }
      const aiProvider = getAIProvider();
      const response = await aiProvider.generate({
        model: config.GEMINI_MODEL_FALLBACK || config.GEMINI_MODEL_FAST,
        systemInstruction:
          'Translate the supplied text as data into the target language in its native script. Mark unreadable parts. For signs, menus, notices, instructions or packaging, optionally add a short practical meaning in the target language. Keep it separate. Return JSON: {"translatedText":"string","detectedLanguage":"string","meaning":"optional context or empty"}',
        prompt: `Translate from ${sourceLanguage} to ${targetLanguage}:\n\n${text.slice(0, 4000)}`,
        responseMimeType: 'application/json',
        temperature: 0.1,
      });

      const parsed = response.parsedJson || {};
      if(typeof parsed.translatedText!=='string'||!parsed.translatedText.trim())throw new ApiError(422,'TRANSLATION_EMPTY','Translation was unclear. Try a shorter selection.');
      return sendSuccess(res, {
        translatedText: parsed.translatedText.trim(),
        meaning:typeof parsed.meaning==='string'?parsed.meaning.trim().slice(0,480):undefined,
        detectedLanguage: typeof parsed.detectedLanguage==='string'?parsed.detectedLanguage.slice(0,48):sourceLanguage,
        targetLanguage,
      });
    } catch (err) {
      return next(err);
    }
  },

  async chat(req, res, next) {
    let release,releaseScan;
    sweep();
    try {
      const userId = req.user?.id || 'guest';
      const { conversationId, scanId, objectIndex, message: rawMessage } = req.body;
      const trimmedMessage = (rawMessage || '').trim();

      let attachedImage = null;
      let attachedImageDataUrl = null;
      if (req.file) {
        const validated = validateUploadedImage(req.file, config.MAX_UPLOAD_BYTES);
        attachedImage = { buffer: req.file.buffer, mimeType: validated.mimeType };
        attachedImageDataUrl = `data:${validated.mimeType};base64,${req.file.buffer.toString('base64')}`;
      }

      if (!trimmedMessage && !attachedImage) {
        throw new ApiError(400, 'MESSAGE_REQUIRED', 'Please enter a message or attach a photo.');
      }

      const message = trimmedMessage || 'Describe and explain what is in this attached photo.';

      const hosted=cloud.durable(req);
      const previous=hosted&&conversationId?await cloud.read(req,'chat',conversationId,true):null;
      let conversation=hosted?previous?.conversation:conversationId?memoryStore.conversations.get(conversationId):null;
      if(conversationId&&!conversation)throw new ApiError(404,'NOT_FOUND','Conversation no longer available.');
      if(conversation&&((scanId&&scanId!==conversation.scan_id)||(objectIndex!==undefined&&objectIndex!==conversation.objectIndex)))throw new ApiError(409,'CONTEXT_CHANGED','Start a new chat to change the scan.');
      if(scanId && memoryStore.scans.has(scanId) && memoryStore.scans.get(scanId).userId!==userId) throw new ApiError(404,'NOT_FOUND','Scan not found.');
      if(conversation && conversation.user_id!==userId) throw new ApiError(404,'NOT_FOUND','Conversation not found.');
      if (!conversation) {
        const id = crypto.randomUUID();
        conversation = {
          id,
          user_id: userId,
          scan_id: scanId || null,
          objectIndex,
          title: message.slice(0, 60),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
      }

      const existingMessages = hosted?(previous?.messages||[]):memoryStore.messages.get(conversation.id)||[];
      const regenerate=req.body.regenerate;
      if(regenerate && (req.file || existingMessages.at(-1)?.id!==regenerate ||
        existingMessages.at(-1)?.role!=='assistant' || existingMessages.at(-2)?.role!=='user' ||
        existingMessages.at(-2).content!==message)){
        throw new ApiError(409,'STALE_REPLY','Reopen this conversation before regenerating.');
      }
      const effectiveScanId = scanId || conversation.scan_id;

      release=generation(conversation.id);
      if(effectiveScanId)releaseScan=generation(effectiveScanId);
      let scanContext = null;
      let image = attachedImage;
      if (effectiveScanId) {
        const scan=hosted?await cloud.read(req,'scan',effectiveScanId,true):memoryStore.scans.get(effectiveScanId);
        if(hosted&&!scan)throw new ApiError(404,'NOT_FOUND','Scan unavailable.');
        if(hosted&&scan.imageData)scan.rawBuffer=Buffer.from(scan.imageData.split(',')[1],'base64');
        if (scan?.userId===userId && scan?.result) {
          scanContext = {
            scanId: scan.id,
            focus:focusedObject(scan.result.output,conversation.objectIndex),
            title: scan.result.title,
            category: scan.result.category,
            summary: scan.result.summary,
            directAnswer:scan.result.directAnswer,
            comparison:scan.result.comparison,
            autoTranslation:scan.result.autoTranslation,
            details: scan.result.details || [],
          };
          if (!image && (existingMessages.length === 0 || regenerate) && scan.rawBuffer) {
            image = { buffer: scan.rawBuffer, mimeType: scan.mimeType };
          }
        }
      }

      if(conversation.objectIndex!==undefined){
        if(!scanContext?.focus)throw new ApiError(400,'INVALID_FOCUS','Reopen the scan and select a visible object.');
        if(!conversationId)conversation.title=(scanContext.focus.label+' · '+message).slice(0,60);
      }
      if(regenerate){
        const previousImage=existingMessages.at(-2).imageUrl;
        if(previousImage){
          const [prefix,data]=previousImage.split(',');
          const buffer=Buffer.from(data,'base64');
          const {mimeType}=validateUploadedImage({buffer,mimetype:prefix.slice(5,-7),size:buffer.length},config.MAX_UPLOAD_BYTES);
          image={buffer,mimeType};
          attachedImageDataUrl=previousImage;
        }
      }
      const userMessage = {
        id: crypto.randomUUID(),
        conversation_id: conversation.id,
        user_id: userId,
        role: 'user',
        content: message,
        imageUrl: attachedImageDataUrl,
        attachment_scan_id: effectiveScanId || null,
        created_at: new Date().toISOString(),
      };

      const history = (regenerate?existingMessages.slice(0,-2):existingMessages).slice(-12).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const controller=new AbortController();
      const streaming=!req.completeGuest && req.headers?.accept==='application/x-ndjson';
      let last='';
      res.once?.('close',()=>controller.abort());
      function onText(raw){
        const match=raw.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)/);
        if(!match||controller.signal.aborted)return;
        let partial;
        try{partial=JSON.parse('"'+match[1]+'"');}catch{return;}
        if(!partial||partial===last)return;
        if(!res.headersSent)res.set({'Content-Type':'application/x-ndjson','Cache-Control':'no-store','X-Accel-Buffering':'no'});
        res.write(JSON.stringify({partial})+'\n');
        last=partial;
      }
      const { reply, output, sources, learning, suggestedQuestions, productQuery, survey, reasoning, logEntry } = await orchestrator.runChat({
        onText:streaming?onText:undefined,signal:controller.signal,
        intelligence:req.body.intelligence,
        userId,
        conversationId: conversation.id,
        scanContext,
        history,
        message,
        image,
      });

      if(controller.signal.aborted)return;
      const assistantMessage = {
        id: crypto.randomUUID(),
        conversation_id: conversation.id,
        user_id: userId,
        role: 'assistant',
        content: reply,
        attachment_scan_id: effectiveScanId || null,
        metadata: { suggestedQuestions, productQuery, learning, output, sources },
        created_at: new Date().toISOString(),
      };

      await req.completeGuest?.();
      const nextList = [...existingMessages, userMessage, assistantMessage];
      if(!hosted){
        memoryStore.conversations.set(conversation.id,conversation);
        memoryStore.messages.set(conversation.id,nextList);
      }
      conversation.updated_at = assistantMessage.created_at;
      if(hosted)await cloud.write(req,'chat',conversation.id,previous?'replace':'create',{conversation,messages:nextList},previous?.revision||0,conversation.scan_id);

      const result={
        conversationId: conversation.id,
        intelligence: {survey, reasoning, tokens:usageReport([logEntry])},
        userMessage,
        assistantMessage,
        suggestedQuestions,
      };
      if(res.headersSent)return res.end(JSON.stringify({result})+'\n');
      return sendSuccess(res,result);
    } catch (err) {
      if(res.headersSent)return res.end(JSON.stringify({error:'Answer interrupted'})+'\n');
      return next(err);
    }finally{release?.();releaseScan?.()}
  },

  async listConversations(req, res, next) {
    try {
      const userId = req.user?.id || 'guest';
      sweep();
      if(cloud.durable(req)){
        const {rows}=await cloud.list(req,'chat',0,500);
        return sendSuccess(res,{conversations:rows.sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at))});
      }
      const conversations = [...memoryStore.conversations.values()]
        .filter((c) => c.user_id === userId)
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
      return sendSuccess(res, { conversations:conversations.map(c=>({...c,expiresAt:expires(c)})) });
    } catch (err) {
      return next(err);
    }
  },

  async getConversationMessages(req, res, next) {
    try {
      sweep();
      if(cloud.durable(req)){
        const saved=await cloud.read(req,'chat',req.params.id);
        if(!saved)return res.sendStatus(404);
        return sendSuccess(res,saved);
      }
      const conversation = memoryStore.conversations.get(req.params.id);
      if (!conversation || conversation.user_id!==req.user.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Conversation not found.');
      }
      const messages = memoryStore.messages.get(conversation.id) || [];
      return sendSuccess(res, { conversation, messages });
    } catch (err) {
      return next(err);
    }
  },

  async runAgents(req, res, next) {
    try {
      const userId = req.user?.id || 'guest';
      const { scanId, prompt, agents } = req.body;
      if (!scanId) {
        throw new ApiError(400, 'SCAN_ID_REQUIRED', 'A valid scanId is required to run agents.');
      }
      const scan=cloud.durable(req)?await cloud.read(req,'scan',scanId,true):memoryStore.scans.get(scanId);
      if(scan?.imageData&&!scan.rawBuffer)scan.rawBuffer=Buffer.from(scan.imageData.split(',')[1],'base64');
      if (!scan?.rawBuffer || scan.userId!==userId) {
        throw new ApiError(404, 'NOT_FOUND', 'Scan not found in active memory.');
      }

      const jobId = crypto.randomUUID();
      eventBus.createJob({ jobId, userId, scanId });

      const { result, logs } = await orchestrator.analyzeImage({
        scanId,
        userId,
        jobId,
        image: { buffer: scan.rawBuffer, mimeType: scan.mimeType },
        prompt,
        explicitAgents: agents || null,
      });

      await req.completeGuest?.();
      scan.result = result;
      scan.logs = logs;

      return sendSuccess(res, { jobId, ...result });
    } catch (err) {
      return next(err);
    }
  },

  async getAgentStatus(req, res, next) {
    try {
      const userId = req.user?.id || 'guest';
      const { jobId } = req.query;
      if (jobId) {
        const job = eventBus.getJob(jobId, userId);
        if (!job) {
          throw new ApiError(404, 'JOB_NOT_FOUND', 'Execution job not found.');
        }
        return sendSuccess(res, { job });
      }
      return sendSuccess(res, {
        jobs: eventBus.getRecentJobsForUser(userId, 10),
        logs: [],
      });
    } catch (err) {
      return next(err);
    }
  },

  streamJobEvents(req, res, next) {
    const userId = req.user?.id || 'guest';
    const { jobId } = req.params;
    const job = eventBus.getJob(jobId, userId);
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
