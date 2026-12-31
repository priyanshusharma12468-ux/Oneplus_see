import * as cloud from '../services/cloudLibrary.js';
import {expires,sweep,referenced} from '../services/retention.js';
import { usageReport } from '../orchestrator/adaptive.js';
import { explanationGuidance } from '../schemas/scan.schema.js';
// DB-bypass mode: no Supabase storage or DB — image is kept in-memory for analysis.
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { orchestrator } from '../orchestrator/orchestrator.js';
import { eventBus } from '../services/eventBus.service.js';
import { memoryStore } from '../services/memoryStore.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { validateUploadedImage } from '../utils/imageValidation.js';

function formatInMemoryScan(record) {
  return {
    id: record.id,
    flags: record.flags, revision:record.revision||0, expiresAt:expires(record),
    scanId: record.id,
    status: record.status,
    intent: record.intent,scanMode:record.scanMode,
    prompt: record.prompt,
    mimeType: record.mimeType,
    fileSize: record.fileSize,
    imageUrl: record.imageData,
    secondImageUrl: record.secondImageData || null,
    createdAt: record.createdAt,
    category: record.result?.category || 'general',
    title: record.result?.title || 'Scan',
    output:record.result?.output,
    directAnswer: record.result?.directAnswer,
    summary: record.result?.summary || '',
    details: record.result?.details || [],
    agentsUsed: record.result?.agentsUsed || [],
    suggestedQuestions: record.result?.suggestedQuestions || [],
    confidence: record.result?.confidence ?? null,
    sources: record.result?.sources || [],
    exercise:record.result?.exercise,
    autoTranslation: record.result?.autoTranslation,
    buyInfo:record.result?.buyInfo,
    nutritionProfile: record.result?.nutritionProfile || null,
    safetyPrecautions: record.result?.safetyPrecautions || [],
    practicalTips: record.result?.practicalTips || [],
    comparison: record.result?.comparison || null,
    agentLogs: record.logs || [],
  };
}

export const scanController = {
  async createScan(req, res, next) {
    const wantsStream = !req.completeGuest && (
      req.query.stream === 'true' ||
      (req.headers.accept && req.headers.accept.includes('text/event-stream')));

    const jobId = crypto.randomUUID();
    const userId = req.user?.id || 'guest';
    const scanId = crypto.randomUUID();
    let unsubscribe = null;

    try {
      const validatedFile = validateUploadedImage(req.file, config.MAX_UPLOAD_BYTES);
      const validatedSecondFile = req.secondFile
        ? validateUploadedImage(req.secondFile, config.MAX_UPLOAD_BYTES)
        : null;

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

      const aiStart=performance.now();
      const { result, intent, logs, survey, reasoning } = await orchestrator.analyzeImage({
        intelligence:req.body.intelligence,
        translationTarget:req.body.translationTarget,
        scanId,
        userId,
        jobId,
        image: {
          buffer: req.file.buffer,
          mimeType: validatedFile.mimeType,
        },
        secondImage: validatedSecondFile
          ? {
              buffer: req.secondFile.buffer,
              mimeType: validatedSecondFile.mimeType,
            }
          : null,
        guidance:explanationGuidance(req.body),
        prompt: req.body.prompt,
        mode: req.body.mode,
      });

      const ai=Math.round(performance.now()-aiStart);
      const hashBuilder = crypto
        .createHash('sha256')
        .update(req.file.buffer);
      if (req.secondFile?.buffer) {
        hashBuilder.update(req.secondFile.buffer);
      }
      const imageHash = hashBuilder
        .update(`|${req.body.mode || 'auto'}|${req.body.compareLayout || 'single'}|${req.body.prompt || ''}`)
        .digest('hex');

      const secondImageData = validatedSecondFile
        ? `data:${validatedSecondFile.mimeType};base64,${req.secondFile.buffer.toString('base64')}`
        : null;

      const scanRecord = {
        id: scanId,
        jobId,
        userId,
        imageHash,
        status: 'completed',
        intent,
        prompt: req.body.prompt || null,
        mimeType: validatedFile.mimeType,
        fileSize: validatedFile.size,
        rawBuffer: req.file.buffer,
        imageData: `data:${validatedFile.mimeType};base64,${req.file.buffer.toString('base64')}`,
        secondImageData,
        createdAt: new Date().toISOString(),
        result,
        logs,
      };
      scanRecord.scanMode=req.body.mode||'auto';
      const dbStart=performance.now();
      await req.completeGuest?.();
      let persistence;
      if(cloud.durable(req)){
        const payload={...scanRecord};
        delete payload.rawBuffer;
        try{Object.assign(scanRecord,await cloud.write(req,'scan',scanId,'create',payload))}
        catch{persistence='Cloud save failed. Keep this result open or save on this device.'}
      }else memoryStore.scans.set(scanId,scanRecord);

      const responsePayload = {
        ...result,
        timings:{ai,database:(cloud.durable(req)||req.completeGuest)?Math.round(performance.now()-dbStart):undefined},
        intent,scanMode:scanRecord.scanMode,
        intelligence:{survey, reasoning, tokens:usageReport(logs)},
        prompt: scanRecord.prompt,
        scanId,
        jobId,
        imageUrl: scanRecord.imageData,
        secondImageUrl: secondImageData,
        createdAt: scanRecord.createdAt,expiresAt:scanRecord.expiresAt??expires(scanRecord),persistence,revision:scanRecord.revision,
      };

      if (wantsStream) {
        res.write(`event: complete\ndata: ${JSON.stringify(responsePayload)}\n\n`);
        res.end();
        return;
      }

      return res.status(201).json(responsePayload);
    } catch (err) {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
      eventBus.failJob(jobId, err);

      if (wantsStream && res.headersSent) {
        res.write(
          `event: error\ndata: ${JSON.stringify({
            success: false,
            error: {
              code: 'SCAN_FAILED',
              message: 'Scan analysis failed. Please try again.',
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
      const userId = req.user?.id || 'guest';
      const { search, category } = req.query;
      sweep();
      if(cloud.durable(req)){
        const offset=Math.max(0,Number(req.query.offset)||0);
        const {rows,total}=await cloud.list(req,'scan',offset,10);
        return sendSuccess(res,{scans:rows.map(s=>({...formatInMemoryScan(s),expiresAt:s.expiresAt})),total,
          next:offset+rows.length<total&&rows.length?offset+rows.length:null,removed:offset?[]:await cloud.removed(req)});
      }
      let scans = [...memoryStore.scans.values()]
        .filter((s) => s.userId === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(formatInMemoryScan);

      if (category && category !== 'all') {
        scans = scans.filter((item) => item.category.toLowerCase() === category.toLowerCase());
      }
      if (search) {
        const needle = search.toLowerCase();
        scans = scans.filter(
          (item) =>
            item.title.toLowerCase().includes(needle) ||
            item.summary.toLowerCase().includes(needle) ||
            item.category.toLowerCase().includes(needle)
        );
      }

      const offset=Number(req.query.offset)||0,limit=Number(req.query.limit)||30;
      return sendSuccess(res,{scans:scans.slice(offset,offset+limit),total:scans.length,next:offset+limit<scans.length?offset+limit:null});
    } catch (err) {
      return next(err);
    }
  },

  async getScan(req, res, next) {
    try {
      const userId = req.user?.id || 'guest';
      sweep();
      const record = cloud.durable(req)?await cloud.read(req,'scan',req.params.id):memoryStore.scans.get(req.params.id);
      if (!record || record.userId !== userId) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Scan not found.' },
        });
      }
      return sendSuccess(res, { scan: formatInMemoryScan(record) });
    } catch (err) {
      return next(err);
    }
  },

  async deleteScan(req, res, next) {
    try {
      if(cloud.durable(req)){
        const row=await cloud.read(req,'scan',req.params.id);
        if(!row)return res.sendStatus(404);
        await cloud.write(req,'scan',row.id,'delete',{},row.revision);
        return sendSuccess(res,{deletedId:row.id});
      }
      if(memoryStore.scans.get(req.params.id)?.userId!==req.user.id) return res.sendStatus(404);
      if(referenced(req.params.id))return res.status(409).json({error:{message:'This scan is used by a conversation.'}});
      memoryStore.scans.delete(req.params.id);
      for(const [key,item] of memoryStore.savedItems){
        if(item.user_id===req.user.id && item.scan_id===req.params.id) memoryStore.savedItems.delete(key);
      }
      return sendSuccess(res, { deletedId: req.params.id });
    } catch (err) {
      return next(err);
    }
  },
};
