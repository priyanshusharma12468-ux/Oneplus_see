import {guestFetch} from './guestAccess.js';
import { intelligentRequest } from './intelligence.js';
import { loadUserPreferences } from '../utils/preferences.js';
import { currentOwner } from '../utils/identity.js';
import { ApiClientError, apiFetch, identityHeaders, getApiBaseUrl } from './apiClient.js';

function parseSseChunk(rawEvent) {
  let eventName = 'message';
  const dataLines = [];
  for (const line of rawEvent.split(/\r?\n/)) {
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim());
    }
  }
  if (!dataLines.length) return null;
  try {
    return { event: eventName, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return null;
  }
}

import {schedule} from '../performance/scheduler.js';
import {metrics} from '../performance/engine.js';
import {cached,fingerprint} from '../performance/cache.js';
import {measureScan} from '../performance/scanMetrics.js';
import {recover,waitOnline} from '../performance/recovery.js';
import {loadLocalScans} from '../utils/localScans.js';

const running=new Map();
const revision=import.meta.env?.VITE_SCAN_REVISION||'2.5-vision-1';
async function analyze(options,signal,intelligence,trace){
  const {file,secondFile,mode='auto',prompt='',compareLayout='single',onStage}=options;
  const prefs=loadUserPreferences();
  const owner=currentOwner();
  const canCache=globalThis.crypto?.subtle&&!prefs.privateSession&&prefs.cacheExplanations&&!/^(guest|local):/.test(owner)&&!intelligence.survey;
  const key=canCache?await fingerprint([JSON.stringify([revision,owner,mode,prompt,compareLayout,intelligence,
    prefs.interests,prefs.explanationStyle,prefs.defaultTranslateLanguage,file.size,file.type,secondFile?.size,secondFile?.type]),file,secondFile||'']):null;
  let sent=false;
  const load=async()=>{
    sent=true;
    if(navigator.onLine===false){
      onStage?.({phase:'offline',message:'Waiting for a connection'});
      await waitOnline(signal);
      onStage?.({message:'Sending image…'});
    }
    if(owner!==currentOwner())throw Error('Account changed.');
    if(['slow-2g','2g'].includes(navigator.connection?.effectiveType)){
      onStage?.({phase:'slow',message:'Sending image…'});
    }
    let result;
    let scanId,partial;
    const stage=onStage?event=>{
      if(event.scanId)scanId=event.scanId;
      if(event.preview?.title)partial=event.preview;
      onStage(event);
    }:undefined;
    try{
      result=await recover(inner=>{
        if(owner!==currentOwner())throw Error('Account changed.');
        return scanService.sendScan({...options,onStage:stage,intelligence,signal:inner,trace});
      },signal,onStage,trace.row);
    }catch(error){
      if(signal.aborted||owner!==currentOwner()||!scanId)throw error;
      if(!navigator.onLine){
        onStage?.({phase:'offline',message:'Reconnecting to your scan…'});
        await waitOnline(signal);
      }
      if(owner!==currentOwner())throw error;
      try{
        const response=await apiFetch('/api/scans/'+encodeURIComponent(scanId),{signal});
        result=response.scan;
      }catch{
        if(!partial||signal.aborted||owner!==currentOwner())throw error;
        result={...partial,scanId,createdAt:new Date().toISOString(),persistence:'Partial result. Cloud save could not be confirmed.'};
      }
    }
    if(!result?.scanId||typeof result.title!=='string'||!result.title.trim())throw Error('Incomplete scan result. Please try again.');
    trace.first();
    for(const k of ['ai','database'])if(Number.isFinite(result.timings?.[k]))trace.row[k]=result.timings[k];
    return result;
  };
  const start=performance.now();
  const result=!key?await load():
    await cached(['scan:',key],load,300000,false,value=>loadLocalScans().some(s=>s.id===value.scanId));
  trace.row.hit=!sent;
  trace.row.analysis=performance.now()-start;
  trace.first();
  return result;
}

export const scanService = {
  analyzeImage(options){
    const previous=running.get(options.file);
    if(previous && previous.owner===currentOwner() && ['signal','secondFile','mode','prompt','subject','compareLayout'].every(k=>previous.options[k]===options[k]))return previous.promise;
    const trace=measureScan(options.file);
    const promise=schedule(async signal=>{
      metrics.requests++;
      try{return await intelligentRequest('scan', [options.prompt,options.subject].filter(Boolean).join(' '), intelligence =>
        analyze(options,signal,intelligence,trace));}
      finally{metrics.requests--;}
    },options.signal).then(result=>{trace.finish('ok');return result},error=>{
      trace.finish(options.signal?.aborted?'cancelled':'error');
      throw error;
    }).finally(()=>{if(running.get(options.file)?.promise===promise)running.delete(options.file)});
    running.set(options.file,{owner:currentOwner(),options,promise});
    return promise;
  },
  async sendScan({ trace, intelligence, file, secondFile = null, prompt = '', mode = 'auto', compareLayout = 'single', onStage, signal }) {
    const owner=currentOwner();
    const {interests,explanationStyle,defaultTranslateLanguage}=loadUserPreferences();
    const formData = new FormData();
    if (intelligence) formData.append('intelligence',JSON.stringify(intelligence));
    formData.append('interests',interests.join(','));
    formData.append('explanationStyle',intelligence?.style || explanationStyle);
    if (mode === 'auto') formData.append('translationTarget', defaultTranslateLanguage);
    formData.append('image', file);
    if (secondFile) {
      formData.append('secondImage', secondFile);
    }
    formData.append('prompt', prompt);
    formData.append('mode', mode);
    if (mode === 'compare') {
      formData.append('compareLayout', compareLayout);
    }

    if (typeof onStage !== 'function') {
      return apiFetch('/api/scan', {
        method: 'POST',
        body: formData,
        signal,
      });
    }

    const started=performance.now();
    let response;
    try {
      response = await guestFetch(getApiBaseUrl(),'/api/scan?stream=true', {
        method: 'POST',
        headers: { ...await identityHeaders(), Accept: 'text/event-stream' },
        body: formData,
        signal,
      });
    } catch (err) {
      if(err.code==='GUEST_UNAVAILABLE')throw err;
      if (err.name === 'AbortError') {
        throw new ApiClientError('Analysis was cancelled.', { status: 0, code: 'ABORTED' });
      }
      throw new ApiClientError(
        'Connection lost. Reconnect and check your Library before trying again.',
        { status: 0, code: 'NETWORK_UNAVAILABLE' }
      );
    }

    if(owner!==currentOwner()) throw new Error('Account changed.');
    if(trace && response.headers.get('content-type')?.includes('text/event-stream'))trace.row.uploadToHeaders=performance.now()-started;
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
      const data = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
      if (!response.ok) {
        const statusHint =
          response.status === 413
            ? 'Image is too large to upload (max 4.5 MB on Vercel). Try cropping a smaller region or taking a lighter photo.'
            : null;
        const error=new ApiClientError(
          data?.error?.message || statusHint || `Scan failed with status ${response.status}.`,
          {
            status: response.status,
            code: data?.error?.code || (response.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'SCAN_FAILED'),
            details: data?.error?.details || null,
          }
        );
        error.retryAfter=Number(response.headers.get('retry-after'))||0;
        throw error;
      }
      if(owner!==currentOwner()) throw new Error('Account changed.');
      return data;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split(/\r?\n\r?\n/);
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const parsed = parseSseChunk(chunk);
        if (!parsed) continue;
        if(owner!==currentOwner()||signal?.aborted)throw new DOMException('Cancelled','AbortError');
        if(parsed.event==='init')onStage({scanId:parsed.data.scanId,message:'Image received'});
        if(parsed.event==='result'||parsed.data?.meta?.preview){
          trace?.first();
          onStage({preview:parsed.data.meta?.preview||parsed.data,message:parsed.event==='result'?'Saving scan…':'Checking details…'});
        }else if (parsed.event === 'stage') {
          onStage(parsed.data);
        } else if (parsed.event === 'complete') {
          finalResult = parsed.data;
          if(finalResult?.scanId)return finalResult;
        } else if (parsed.event === 'error') {
          const errorCode = parsed.data?.error?.code || parsed.data?.code || 'SCAN_FAILED';
          const errorMessage =
            parsed.data?.error?.message || parsed.data?.message || 'Image analysis failed.';
          throw new ApiClientError(errorMessage, {
            status: errorCode === 'AI_PROVIDER_NOT_CONFIGURED' ? 503 : 500,
            code: errorCode,
          });
        }
      }
    }

    if (!finalResult) {
      throw new ApiClientError('Analysis ended before returning results.', {
        status: 502,
        code: 'INCOMPLETE_STREAM',
      });
    }

    if(owner!==currentOwner()) throw new Error('Account changed.');
    return finalResult;
  },

  async listScans({ search = '', category = '',offset=0,signal } = {}) {
    const params = new URLSearchParams();
    params.set('offset',offset);
    if (search) params.set('search', search);
    if (category && category !== 'all') params.set('category', category);
    const query = params.toString() ? `?${params.toString()}` : '';
    const owner=currentOwner();
    const result=await apiFetch('/api/scans'+query,{signal});
    let next=result.next;
    const scans=[...(result.scans||[])];
    while(Number.isInteger(next) && next>offset && scans.length<result.total){
      if(currentOwner()!==owner || signal?.aborted)throw new DOMException('Cancelled','AbortError');
      offset=next;
      params.set('offset',offset);
      const page=await apiFetch('/api/scans?'+params.toString(),{signal});
      scans.push(...page.scans);
      next=page.next;
    }
    return {...result,scans};
  },

  async getScan(scanId) {
    return apiFetch(`/api/scans/${encodeURIComponent(scanId)}`);
  },

  async deleteScan(scanId) {
    return apiFetch(`/api/scans/${encodeURIComponent(scanId)}`, {
      method: 'DELETE',
    });
  },

  async getAgentStatus({ jobId, scanId } = {}) {
    const params = new URLSearchParams();
    if (jobId) params.set('jobId', jobId);
    if (scanId) params.set('scanId', scanId);
    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch(`/api/agents/status${query}`);
  },

  async translateText({ text, sourceLanguage = 'auto', targetLanguage = 'Hindi' }) {
    return apiFetch('/api/translate', {
      method: 'POST',
      body: JSON.stringify({ text, sourceLanguage, targetLanguage }),
    });
  },
};
