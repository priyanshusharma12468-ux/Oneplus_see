import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authController, usernameSession } from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { accountSchema, loginSchema, registerSchema, updateProfileSchema } from '../schemas/auth.schema.js';

const router = Router();

const loginLimit=rateLimit({windowMs:600000,limit:15,standardHeaders:true,legacyHeaders:false,
  message:{error:{message:'Too many attempts. Try again later.'}}});
router.post('/signup',loginLimit,validate(accountSchema),usernameSession);
router.post('/signin',loginLimit,validate(accountSchema),usernameSession);

router.post('/register', loginLimit, validate(registerSchema), authController.register);
router.post('/login', loginLimit, validate(loginSchema), authController.login);
router.get('/me', authMiddleware, authController.me);
router.patch('/me', authMiddleware, validate(updateProfileSchema), authController.updateMe);

export default router;
