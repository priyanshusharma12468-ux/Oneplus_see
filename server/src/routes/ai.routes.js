import {libraryInput,libraryController} from '../learning/library.js';
import {videos,videoInput} from '../learning/videos.js';
import {learning,request} from '../learning/engine.js';
import { memoryController, memoryRequest } from '../controllers/memory.js';
import { Router } from 'express';
import { aiController } from '../controllers/ai.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { aiRateLimiter } from '../middleware/rateLimit.middleware.js';
import { optionalUploadImageMiddleware } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { agentStatusQuerySchema, runAgentsSchema } from '../schemas/agent.schema.js';
import { chatRequestSchema, conversationIdParamSchema } from '../schemas/chat.schema.js';

const router = Router();
router.post('/learn/library',authMiddleware,aiRateLimiter,validate(libraryInput),libraryController);
router.post('/learn',authMiddleware,aiRateLimiter,validate(request),learning);
router.post('/learn/videos',authMiddleware,aiRateLimiter,validate(videoInput),videos);

router.post('/memory', authMiddleware, aiRateLimiter, validate(memoryRequest), memoryController);
router.post('/translate', authMiddleware, aiRateLimiter, aiController.translate);
router.post(
  '/chat',
  authMiddleware,
  aiRateLimiter,
  optionalUploadImageMiddleware,
  validate(chatRequestSchema),
  aiController.chat
);
router.get('/chat/conversations', authMiddleware, aiController.listConversations);
router.get(
  '/chat/conversations/:id',
  authMiddleware,
  validate(conversationIdParamSchema, 'params'),
  aiController.getConversationMessages
);

router.post('/agents/run', authMiddleware, aiRateLimiter, validate(runAgentsSchema), aiController.runAgents);
router.get('/agents/status', authMiddleware, validate(agentStatusQuerySchema, 'query'), aiController.getAgentStatus);
router.get('/agents/events/:jobId', authMiddleware, aiController.streamJobEvents);

export default router;
