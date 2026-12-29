import {mark} from '../services/retention.js';
// DB-bypass mode: stores saved bookmarks in memory.
import crypto from 'node:crypto';
import { memoryStore } from '../services/memoryStore.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const libraryController = {
  async saveItem(req, res, next) {
    try {
      const userId = req.user?.id || 'guest';
      const { scanId, scanResultId, notes, tags } = req.body;
      const scan = memoryStore.scans.get(scanId);

      if(scan?.userId!==userId) return res.sendStatus(404);
      const existing=[...memoryStore.savedItems.values()].find(x=>x.user_id===userId&&x.scan_id===scanId);
      if(existing)return sendSuccess(res,{savedItem:existing});
      mark(scan,'saved',true);
      const saved = {
        id: crypto.randomUUID(),
        user_id: userId,
        scan_id: scanId,
        scan_result_id: scanResultId || null,
        notes: notes || null,
        tags: tags || [],
        created_at: new Date().toISOString(),
        imageUrl: scan?.imageData || null,
        scans: scan
          ? {
              scan_results: [
                {
                  category: scan.result?.category,
                  title: scan.result?.title,
                  summary: scan.result?.summary,
                  details: scan.result?.details,
                  agents_used: scan.result?.agentsUsed,
                  suggested_questions: scan.result?.suggestedQuestions,
                  sources: scan.result?.sources,
                },
              ],
            }
          : null,
      };

      memoryStore.savedItems.set(saved.id, saved);
      return sendSuccess(res, { savedItem: saved }, 201);
    } catch (err) {
      return next(err);
    }
  },

  async listSaved(req, res, next) {
    try {
      const userId = req.user?.id || 'guest';
      const savedItems = [...memoryStore.savedItems.values()]
        .filter((item) => item.user_id === userId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      return sendSuccess(res, { savedItems });
    } catch (err) {
      return next(err);
    }
  },

  async deleteSaved(req, res, next) {
    try {
      if(memoryStore.savedItems.get(req.params.id)?.user_id!==req.user.id) return res.sendStatus(404);
      const scan=memoryStore.scans.get(memoryStore.savedItems.get(req.params.id).scan_id);
      if(scan?.userId===req.user.id)mark(scan,'saved',false);
      memoryStore.savedItems.delete(req.params.id);
      return sendSuccess(res, { deletedId: req.params.id });
    } catch (err) {
      return next(err);
    }
  },
};
