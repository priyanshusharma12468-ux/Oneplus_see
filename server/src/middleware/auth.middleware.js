import { getSupabasePublic } from '../config/supabase.js';
import { ApiError } from '../utils/apiError.js';

export async function authMiddleware(req, _res, next) {
  try {
    const autoBypassOnVercel =
      process.env.VERCEL === '1' && !process.env.SUPABASE_URL && process.env.DB_BYPASS !== 'false';
    if (process.env.DB_BYPASS === 'true' || autoBypassOnVercel) {
      req.user = req.user || { id: 'guest', email: 'guest@local' };
      req.accessToken = null;
      return next();
    }

    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Missing or invalid authorization token.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Empty authorization token.');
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
