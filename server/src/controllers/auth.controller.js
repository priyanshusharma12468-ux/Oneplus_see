import { createHash } from 'node:crypto';
import { getSupabasePublic } from '../config/supabase.js';
import { dbService } from '../services/supabaseDb.service.js';
import { ApiError } from '../utils/apiError.js';
import { sendSuccess } from '../utils/apiResponse.js';

// Supabase enforces uniqueness atomically on the private sign-in alias.
export function accountAlias(username) {
  return createHash('sha256').update(username).digest('hex')+'@accounts.luminous.invalid';
}

export async function usernameSession(req,res,next){
  try {
    const {username,password}=req.body;
    const email=accountAlias(username);
    const {data,error}=await getSupabasePublic().auth.signInWithPassword({email,password});
    if(error || !data?.session || data.user?.app_metadata?.luminous_id!==username){
      throw new ApiError(401,'INVALID_CREDENTIALS','Incorrect username or password.');
    }
    return sendSuccess(res,{user:data.user,session:data.session});
  } catch(err){next(err);}
}

export const authController = {
  async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const supabase = getSupabasePublic();

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data?.session) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', error?.message || 'Invalid email or password.');
      }

      let profile = null;
      try {
        profile = await dbService.getProfile(data.user.id);
      } catch {
        profile = null;
      }

      return sendSuccess(res, {
        user: data.user,
        profile,
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: data.session.expires_at,
        },
      });
    } catch (err) {
      return next(err);
    }
  },

  async me(req, res, next) {
    try {
      const profile = await dbService.getProfile(req.user.id);
      return sendSuccess(res, {
        user: {
          id: req.user.id,
          email: req.user.email,
        },
        profile,
      });
    } catch (err) {
      return next(err);
    }
  },

  async updateMe(req, res, next) {
    try {
      const updates = {};
      if (req.body.full_name !== undefined) {
        updates.full_name = req.body.full_name;
      }
      if (req.body.preferences !== undefined) {
        const existing = await dbService.getProfile(req.user.id);
        updates.preferences = {
          ...(existing.preferences || {}),
          ...req.body.preferences,
        };
      }

      const profile = await dbService.updateProfile(req.user.id, updates);
      return sendSuccess(res, { profile });
    } catch (err) {
      return next(err);
    }
  },
};
