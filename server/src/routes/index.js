import { Router } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';
import authRoutes from './auth.routes.js';
import scanRoutes from './scan.routes.js';
import aiRoutes from './ai.routes.js';
import libraryRoutes from './library.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  return sendSuccess(res, {
    status: 'ok',
  });
});

router.use('/auth', authRoutes);
router.use('/', scanRoutes);
router.use('/', aiRoutes);
router.use('/', libraryRoutes);

export default router;
