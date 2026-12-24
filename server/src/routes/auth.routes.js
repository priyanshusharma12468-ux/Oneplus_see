import {verifyClerk} from '../services/clerkSession.js';
import {linkIdentity} from '../services/clerkIdentity.js';
import {getSupabaseAdmin,getSupabasePublic} from '../config/supabase.js';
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
router.get('/session',authMiddleware,(req,res)=>res.json({id:req.user.id,canLink:req.user.isClerk && req.user.id.startsWith('clerk:') && process.env.CLERK_IDENTITY_LINKS==='true'}));
router.post('/link',loginLimit,async(req,res,next)=>{
  if(process.env.CLERK_IDENTITY_LINKS!=='true')return res.sendStatus(404);
  try{
    const id=await linkIdentity({
      admin:getSupabaseAdmin(),verifySession:verifyClerk,
      verifyLegacy:token=>getSupabasePublic().auth.getUser(token)
    },req.body.clerkToken,req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]);
    res.json({id});
  }catch(error){next(error);}
});
router.get('/me', authMiddleware, authController.me);
router.patch('/me', authMiddleware, validate(updateProfileSchema), authController.updateMe);

export default router;
