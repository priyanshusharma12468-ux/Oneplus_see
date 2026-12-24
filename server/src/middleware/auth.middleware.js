import { verifyClerk, clerkOwner } from '../services/clerkSession.js';
import {createHash,randomUUID} from 'node:crypto';
import { getSupabasePublic } from '../config/supabase.js';
import { ApiError } from '../utils/apiError.js';

export async function authMiddleware(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const guest=req.headers['x-luminous-guest'];
    if(!authHeader && !req.originalUrl.startsWith('/api/auth/') &&
       typeof guest==='string' && /^[a-f0-9]{64}$/.test(guest)){
      req.user={id:'guest:'+createHash('sha256').update(guest).digest('hex')};
      return next();
    }
    if (!authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Missing or invalid authorization token.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Empty authorization token.');
    }

    if(token.startsWith('clerk:')){
      const claims=await verifyClerk(token.slice(6));
      req.user={id:await clerkOwner(claims),isClerk:true};
      return next();
    }

    const supabase = getSupabasePublic();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data?.user) {
      throw new ApiError(401, 'INVALID_TOKEN', 'Your session is invalid or expired.');
    }

    req.user = data.user;
    req.accessToken = token;
    return next();
  } catch (err) {
    return next(err);
  }
}

export function optionalScanAuth(req,res,next){
  if(req.headers.authorization || req.headers['x-luminous-guest']) return authMiddleware(req,res,next);
  req.user={id:'anonymous:'+randomUUID()};
  next();
}
