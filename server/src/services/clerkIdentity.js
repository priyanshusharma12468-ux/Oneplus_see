import { ApiError } from '../utils/apiError.js';

// The verifier must authenticate the session and validate its issuer and origin.
// Never accept identity fields from request bodies or user-editable metadata.
export async function linkIdentity({admin, verifySession, verifyLegacy}, clerkToken, legacyToken) {
  if (!clerkToken || !legacyToken) throw new ApiError(401,'SESSION_REQUIRED','Sign in to both accounts.');
  const claims = await verifySession(clerkToken);
  const {data, error} = await verifyLegacy(legacyToken);
  if (!claims?.iss || !claims?.sub || !claims.sid || error || !data?.user?.id || data.user.is_anonymous) {
    throw new ApiError(401,'INVALID_SESSION','Sign in to both accounts again.');
  }
  const link = {issuer:claims.iss, subject:claims.sub, owner_id:data.user.id};
  const result = await admin.from('clerk_identity_links').insert(link);
  if (result.error?.code === '23505') {
    throw new ApiError(409,'ALREADY_LINKED','An account is already linked.');
  }
  if (result.error) throw new ApiError(503,'LINK_UNAVAILABLE','Could not link accounts.');
  return link.owner_id;
}
