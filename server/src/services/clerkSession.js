import { verifyToken } from '@clerk/backend';
import { config } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { ApiError } from '../utils/apiError.js';

export async function verifyClerk(token) {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) throw new ApiError(503,'CLERK_DISABLED','Email sign-in is unavailable.');
  try {
    const claims = await verifyToken(token,{secretKey,authorizedParties:config.corsOrigins});
    if (claims.sid && claims.sub && claims.iss && claims.sts !== 'pending' &&
        config.corsOrigins.includes(claims.azp)) return claims;
  } catch { /* Never log tokens or return provider errors. */ }
  throw new ApiError(401,'INVALID_SESSION','Please sign in again.');
}

export async function clerkOwner({iss,sub}) {
  if (process.env.CLERK_IDENTITY_LINKS==='true') {
    const {data,error}=await getSupabaseAdmin().from('clerk_identity_links')
      .select('owner_id').eq('issuer',iss).eq('subject',sub).maybeSingle();
    if (error) throw new ApiError(503,'LINK_UNAVAILABLE','Account lookup unavailable.');
    if (data) return data.owner_id;
  }
  return 'clerk:'+sub;
}
