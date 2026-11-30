const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');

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

export async function apiFetch(path, options = {}) {
  const token = await tokenGetter();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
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
      'Unable to reach the OSee AI backend server. Verify the server is running and CORS is configured.',
      { status: 0, code: 'NETWORK_UNAVAILABLE' }
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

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

