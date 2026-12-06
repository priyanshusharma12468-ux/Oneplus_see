import { Router } from 'express';
import { aiController } from '../controllers/ai.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { aiRateLimiter } from '../middleware/rateLimit.middleware.js';
import { optionalUploadImageMiddleware } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { agentStatusQuerySchema, runAgentsSchema } from '../schemas/agent.schema.js';
import { chatRequestSchema, conversationIdParamSchema } from '../schemas/chat.schema.js';

const router = Router();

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
