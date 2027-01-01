import {apiOutcome} from '../updates/health.js';
import {guestFetch} from './guestAccess.js';
import { currentOwner, guestId } from '../utils/identity.js';
const configuredApiBaseUrl = (import.meta.env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const isLegacyOrLocalConfiguredUrl =
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configuredApiBaseUrl) ||
  /osee-ai-backend\.onrender\.com/i.test(configuredApiBaseUrl);

const API_BASE_URL = (() => {
  if (typeof window !== 'undefined') {
    if (window.Capacitor?.getPlatform?.()==='android') return 'https://osee-ai-jade.vercel.app';
    const host = window.location.hostname;
    const isLocalHost = host === 'localhost' || host === '127.0.0.1';
    const isVercelHost = host === 'osee-ai-jade.vercel.app' || host.endsWith('.vercel.app');
    if (isVercelHost) {
      // Vercel deployment serves its own /api serverless functions on the same origin
      return '';
    }
    if (!isLocalHost) {
      // On LAN mobile access, route /api through Vite's proxy unless a custom external API URL is explicitly set
      if (configuredApiBaseUrl && !isLegacyOrLocalConfiguredUrl) {
        return configuredApiBaseUrl;
      }
      return '';
    }
  }
  return (configuredApiBaseUrl && !isLegacyOrLocalConfiguredUrl ? configuredApiBaseUrl : '') || (typeof window!=='undefined' && window.location.hostname==='127.0.0.1'?'http://127.0.0.1:4000':'http://localhost:4000');
})();

export class ApiClientError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let tokenGetter = async () => null;

export function setAuthTokenGetter(getter) {
  tokenGetter = getter;
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export async function identityHeaders(){
  const owner=currentOwner();
  const token=await tokenGetter();
  if(owner!==currentOwner()) throw new Error('Account changed. Please retry.');
  if(token) return { Authorization:'Bearer '+token };
  if(!owner.startsWith('guest:') && !owner.startsWith('local:')) throw new Error('Sign in again to continue.');
  return {'X-Luminous-Guest':guestId()};
}

import {coalesce,schedule} from '../performance/scheduler.js';
import {metrics} from '../performance/engine.js';
import {cached} from '../performance/cache.js';

export function apiFetch(path,{background=false,...options}={}){
  const get=!options.method||options.method==='GET';
  const ai=!get && /^\/api\/(product-id|camera-translate|simulation|seethrough|smart-buy|chat)(\/|$)/.test(path);
  const form=options.body instanceof FormData?options.body:null;
  const live=background||path==='/api/product-id'||form?.get('task')==='live';
  const startedAs=currentOwner();
  const run=async signal=>{
    if(startedAs!==currentOwner()||signal?.aborted)throw new DOMException('Cancelled','AbortError');
    metrics.requests++;
    try{
      const result=await request(path,{...options,signal});
      if(startedAs===currentOwner())apiOutcome(path,200);
      return result;
    }
    catch(err){
      if(!signal?.aborted&&startedAs===currentOwner())apiOutcome(path,err.status??0);
      if(get && !signal?.aborted && [502,504].includes(err.status)){
        await new Promise(resolve=>setTimeout(resolve,350));
        if(signal?.aborted||startedAs!==currentOwner())throw new DOMException('Cancelled','AbortError');
        return request(path,{...options,signal});
      }
      throw err;
    }finally{metrics.requests--;}
  };
  if(get && !options.signal && /^\/api\/(scans|saved|health)([/?]|$)/.test(path))return coalesce(path,()=>run());
  if(!ai)return run(options.signal);
  return schedule(signal=>{
    const load=()=>run(signal);
    if(!live && form && (path==='/api/seethrough'||(path==='/api/seethrough/mesh'&&!form.has('partcrafter'))||form.get('task')==='read')){
      const params=Array.from(form).filter(([,v])=>typeof v==='string');
      return cached([path,JSON.stringify(params),form.get('image')||''],load);
    }
    return load();
  },options.signal,live);
}
async function request(path,{onPartial,...options}) {
  const owner=currentOwner();
  const headers = new Headers(options.headers || {});
  if(!['/api/auth/signin','/api/auth/signup','/api/auth/login'].includes(path)){
    for(const [key,value] of Object.entries(await identityHeaders())) headers.set(key,value);
  }

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response;
  try {
    response = await guestFetch(API_BASE_URL,path, {
      ...options,
      headers,
    });
  } catch (err) {
    if(err.code==='GUEST_UNAVAILABLE')throw new ApiClientError(err.message,{code:err.code,status:err.status});
    if (err.name === 'AbortError') {
      throw new ApiClientError('Analysis was cancelled.', { status: 0, code: 'ABORTED' });
    }
    throw new ApiClientError(
      'Unable to reach Luminous. Check your connection and try again.',
      { status: 0, code: 'NETWORK_UNAVAILABLE' }
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if(response.ok&&contentType.includes('application/x-ndjson')){
    const reader=response.body.getReader();
    const decoder=new TextDecoder();
    let buffer='';
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        if(owner!==currentOwner())throw Error('Account changed');
        const lines=(buffer+decoder.decode(value,{stream:true})).split('\n');
        buffer=lines.pop();
        for(const line of lines){
          if(!line)continue;
          const {result,partial,error}=JSON.parse(line);
          if(error)throw Error(error);
          if(result)return result;
          if(typeof partial==='string')onPartial?.(partial);
        }
      }
      throw Error('Answer interrupted. Try again.');
    }finally{reader.cancel().catch(()=>{});}
  }
  if (response.ok && (contentType.startsWith('image/') || contentType.startsWith('model/gltf-binary'))) return response.blob();
  const data = contentType.includes('application/json') ? await response.json() : null;

  if(owner!==currentOwner()) throw new Error('Account changed. Please retry.');
  if (!response.ok) {
    throw new ApiClientError(
      data?.error?.message || `Request failed with status ${response.status}.`,
      {
        status: response.status,
        code: data?.error?.code || 'HTTP_ERROR',
        details: data?.error?.details || null,
      }
    );
  }

  return data;
}

