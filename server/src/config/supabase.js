import { createClient } from '@supabase/supabase-js';
import { config } from './env.js';
import { ApiError } from '../utils/apiError.js';

let adminClient = null;
let publicClient = null;

export function getSupabaseAdmin() {
  if (!config.isSupabaseConfigured) {
    throw new ApiError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Supabase server credentials are not configured. Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
  if (!adminClient) {
    adminClient = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}

export function getSupabasePublic() {
  if (!config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) {
    throw new ApiError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Supabase URL and anon key are required.'
    );
  }
  if (!publicClient) {
    publicClient = createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return publicClient;
}

export function createUserScopedClient(accessToken) {
  if (!config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) {
    throw new ApiError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
  }
  return createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
