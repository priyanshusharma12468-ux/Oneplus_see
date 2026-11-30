import { Router } from 'express';
import { libraryController } from '../controllers/library.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { savedIdParamSchema, saveItemSchema } from '../schemas/saved.schema.js';

const router = Router();

router.post('/saved', authMiddleware, validate(saveItemSchema), libraryController.saveItem);
router.get('/saved', authMiddleware, libraryController.listSaved);
router.delete('/saved/:id', authMiddleware, validate(savedIdParamSchema, 'params'), libraryController.deleteSaved);

export default router;
