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
export const scanService = {
  analyzeImage(options){
    return schedule(async signal=>{
      metrics.requests++;
      try{return await intelligentRequest('scan', [options.prompt,options.subject].filter(Boolean).join(' '), intelligence =>
        scanService.sendScan({...options,signal,intelligence}));}
      finally{metrics.requests--;}
    },options.signal);
  },
  async sendScan({ intelligence, file, secondFile = null, prompt = '', mode = 'auto', compareLayout = 'single', onStage, signal }) {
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

    let response;
    try {
      response = await guestFetch(getApiBaseUrl(),'/api/scan?stream=true', {
        method: 'POST',
        headers: { ...await identityHeaders(), Accept: 'text/event-stream' },
        body: formData,
        signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new ApiClientError('Analysis was cancelled.', { status: 0, code: 'ABORTED' });
      }
      throw new ApiClientError(
        'Unable to reach the Luminous AI backend server. Verify the server is running.',
        { status: 0, code: 'NETWORK_UNAVAILABLE' }
      );
    }

    if(owner!==currentOwner()) throw new Error('Account changed.');
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
      const data = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
      if (!response.ok) {
        const statusHint =
          response.status === 413
            ? 'Image is too large to upload (max 4.5 MB on Vercel). Try cropping a smaller region or taking a lighter photo.'
            : null;
        throw new ApiClientError(
          data?.error?.message || statusHint || `Scan failed with status ${response.status}.`,
          {
            status: response.status,
            code: data?.error?.code || (response.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'SCAN_FAILED'),
            details: data?.error?.details || null,
          }
        );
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
        if (parsed.event === 'stage') {
          onStage(parsed.data);
        } else if (parsed.event === 'complete') {
          finalResult = parsed.data;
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
