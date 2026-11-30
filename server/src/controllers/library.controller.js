import { createSignedScanUrl } from '../services/storage.service.js';
import { dbService } from '../services/supabaseDb.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const libraryController = {
  async saveItem(req, res, next) {
    try {
      const { scanId, scanResultId, notes, tags } = req.body;
      // Verify scan ownership before saving
      await dbService.getScanById(req.user.id, scanId);

      const saved = await dbService.saveItem({
        userId: req.user.id,
        scanId,
        scanResultId,
        notes,
        tags,
      });

      return sendSuccess(res, { savedItem: saved }, 201);
    } catch (err) {
      return next(err);
    }
  },

  async listSaved(req, res, next) {
    try {
      const rows = await dbService.listSavedItems(req.user.id);
      const items = await Promise.all(
        rows.map(async (item) => {
          let imageUrl = null;
          if (item.scans?.storage_path) {
            try {
              imageUrl = await createSignedScanUrl(req.user.id, item.scans.storage_path);
            } catch {
              imageUrl = null;
            }
          }
          return {
            ...item,
            imageUrl,
          };
        })
      );

      return sendSuccess(res, { savedItems: items });
    } catch (err) {
      return next(err);
    }
  },

  async deleteSaved(req, res, next) {
    try {
      await dbService.deleteSavedItem(req.user.id, req.params.id);
      return sendSuccess(res, { deletedId: req.params.id });
    } catch (err) {
      return next(err);
    }
  },
};
