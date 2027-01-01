import releases from './releases.js';
import {enforceSwitch,presence} from './operations.js';
import {transfer} from '../controllers/guestTransfer.js';
import {authMiddleware} from '../middleware/auth.middleware.js';
import {usage} from '../middleware/guest.js';
import { Router } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';
import authRoutes from './auth.routes.js';
import scanRoutes from './scan.routes.js';
import aiRoutes from './ai.routes.js';
import libraryRoutes from './library.routes.js';

const router = Router();

router.use('/releases',releases);
router.post('/presence',(req,res,next)=>req.headers.authorization?next():res.sendStatus(401),authMiddleware,presence);
router.use(enforceSwitch);
router.get('/guest',usage);
router.post('/guest/transfer',authMiddleware,transfer);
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
