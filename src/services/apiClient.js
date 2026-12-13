import { currentOwner, guestId } from '../utils/identity.js';
const configuredApiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const isLegacyOrLocalConfiguredUrl =
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configuredApiBaseUrl) ||
  /osee-ai-backend\.onrender\.com/i.test(configuredApiBaseUrl);

const API_BASE_URL = (() => {
  if (typeof window !== 'undefined') {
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
  return (configuredApiBaseUrl && !isLegacyOrLocalConfiguredUrl ? configuredApiBaseUrl : '') || 'http://localhost:4000';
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

export async function apiFetch(path, options = {}) {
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
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiClientError('Analysis was cancelled.', { status: 0, code: 'ABORTED' });
    }
    throw new ApiClientError(
      'Unable to reach the Luminous AI backend server. Verify the server is running and CORS is configured.',
      { status: 0, code: 'NETWORK_UNAVAILABLE' }
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (response.ok && contentType.startsWith('image/')) return response.blob();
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

