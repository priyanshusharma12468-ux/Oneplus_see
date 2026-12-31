import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {config} from '../config/env.js';
import {getSupabaseAdmin} from '../config/supabase.js';
import {ApiError} from '../utils/apiError.js';
import {authMiddleware} from './auth.middleware.js';

const cookie='luminous_visit';
const digest=value=>createHash('sha256').update(value).digest('hex');
function credential(req){
  const token=req.headers.cookie?.match(/(?:^|;\s*)luminous_visit=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token && digest(token);
}
async function rpc(req,args){
  const {data,error}=await (req.app.locals.guestRpc?.(args) ?? getSupabaseAdmin().rpc('luminous_guest',args));
  if(error || !data)throw new ApiError(503,'GUEST_UNAVAILABLE','Guest access is temporarily unavailable. Try again or sign in.');
  return data;
}

export async function usage(req,res,next){
  try{
    const g=credential(req);
    let data=g && await rpc(req,{op:'read',g});
    if(!data || data.error==='unknown'){
      const token=randomBytes(32).toString('hex');
      const net=createHmac('sha256',config.SUPABASE_SERVICE_ROLE_KEY).update(req.ip).digest('hex');
      data=await rpc(req,{op:'issue',g:digest(token),net});
      if(data.error)throw new ApiError(429,'GUEST_RATE','Too many guest sessions. Please sign in or try later.');
      res.cookie(cookie,token,{httpOnly:true,secure:req.secure||config.NODE_ENV==='production'||!!process.env.VERCEL,
        sameSite:req.headers.origin==='https://localhost'?'none':'lax',path:'/api',maxAge:365*86400000});
    }
    res.json(data);
  }catch(err){next(err)}
}

// Resolve the operation after parsing uploads. Never trust a client-supplied quota category.
export const meter=category=>async function check(req,res,next){
  try{
    if(!req.user && req.headers.authorization)return authMiddleware(req,res,err=>err?next(err):check(req,res,next));
    if(req.accessToken && !req.user.is_anonymous)return next();
    const kind=typeof category==='function'?category(req):category;
    if(!kind)return next();
    if(kind==='live')throw new ApiError(403,'GUEST_LIMIT','Sign in for a live voice session.',{kind});
    const g=credential(req);
    if(!g)throw new ApiError(401,'GUEST_SESSION','Start a guest session or sign in.');
    const rid=req.requestId,lease=randomUUID();
    const call=op=>rpc(req,{g,rid,op,lease,kind});
    const data=await call('reserve');
    if(data.error==='unknown')throw new ApiError(401,'GUEST_SESSION','Refresh your guest session.');
    if(['scan','chat'].includes(data.error))throw new ApiError(403,'GUEST_LIMIT','Your guest allowance is used up.',{...data,kind:data.error});
    if(data.error)throw new ApiError(409,'GUEST_PENDING',data.error==='duplicate'?'This request was already completed.':'Another request is in progress. Try again shortly.');
    let done=false;
    const refund=()=>call('refund').catch(()=>{});
    const release=()=>{
      if(done)return;
      done=true;
      call('release').catch(()=>{}); // Orphaned reservations also expire in Postgres.
    };
    if(res.destroyed)return release();
    res.once('close',()=>{
      if(done && !res.writableFinished)refund();
      else release();
    });
    res.once('finish',release);
    req.completeGuest=async()=>{
      if(done||res.destroyed)throw new ApiError(409,'GUEST_CANCELLED','Request cancelled.');
      let result;
      try{result=await call('commit')}
      catch(err){await refund();throw err}
      if(res.destroyed){await refund();throw new ApiError(409,'GUEST_CANCELLED','Request cancelled.')}
      if(result.error)throw new ApiError(409,'GUEST_EXPIRED','Request expired. Try again.');
      done=true;
      if(!res.headersSent)res.set('X-Luminous-Usage',result.scans+','+result.chats);
    };
    next();
  }catch(err){next(err)}
};
