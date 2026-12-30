import {meter} from '../middleware/guest.js';
import { shopping } from '../shopping/controller.js';
import { smartBuy } from '../controllers/smartBuy.js';
import { translate } from '../controllers/translation.js';
import { detectRegions, simulate, editorInfo } from '../controllers/simulation.js';
import { identifyProduct } from '../controllers/productId.js';
import { seeThrough } from '../controllers/seeThrough.js';
import { reconstruct, meshJob, meshCapabilities } from '../controllers/reconstruction.js';
import { Router } from 'express';
import { scanController } from '../controllers/scan.controller.js';
import { authMiddleware, optionalScanAuth } from '../middleware/auth.middleware.js';
import { publicAiRateLimiter } from '../middleware/rateLimit.middleware.js';
import { simulationUpload, uploadImageMiddleware, optionalUploadImageMiddleware } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { listScansQuerySchema, scanIdParamSchema, scanRequestBodySchema } from '../schemas/scan.schema.js';

const router = Router();

router.post('/smart-buy/research', publicAiRateLimiter, authMiddleware, optionalUploadImageMiddleware, meter(req=>req.file?"scan":req.body?.task==="ask"?"chat":null), shopping);
router.post('/smart-buy', publicAiRateLimiter, optionalUploadImageMiddleware, meter(req=>req.file?"scan":null), smartBuy);
router.post('/camera-translate', publicAiRateLimiter, optionalUploadImageMiddleware, meter(req=>["ask","reply"].includes(req.body?.task)?"chat":null), translate);
router.get('/simulation/provider', editorInfo);
router.post('/simulation/regions', publicAiRateLimiter, uploadImageMiddleware, meter("scan"), detectRegions);
router.post('/simulation', publicAiRateLimiter, simulationUpload, meter("scan"), simulate);
router.post('/product-id', publicAiRateLimiter, uploadImageMiddleware, meter("scan"), identifyProduct);
router.post('/seethrough', publicAiRateLimiter, uploadImageMiddleware, meter(req=>req.file?"scan":"chat"), seeThrough);
router.get('/seethrough/mesh', meshCapabilities);
router.post('/seethrough/mesh', publicAiRateLimiter, uploadImageMiddleware,
  (req,res,next)=>req.body?.partcrafter==='auto'?authMiddleware(req,res,next):next(), meter("scan"), reconstruct);
router.get('/seethrough/mesh/:job',
  (req,res,next)=>req.query.provider==='kaggle'?authMiddleware(req,res,next):next(), meshJob);

router.post(
  '/scan',
  publicAiRateLimiter,
  optionalScanAuth,
  uploadImageMiddleware,
  validate(scanRequestBodySchema),
  meter("scan"), scanController.createScan
);

router.get('/scans', authMiddleware, validate(listScansQuerySchema, 'query'), scanController.listScans);
router.get('/scans/:id', authMiddleware, validate(scanIdParamSchema, 'params'), scanController.getScan);
router.delete('/scans/:id', authMiddleware, validate(scanIdParamSchema, 'params'), scanController.deleteScan);

export default router;
