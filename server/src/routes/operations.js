import { getSupabaseAdmin } from '../config/supabase.js';
import { config } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

const routes = {
  chat: 'chat',
  'smart-buy': 'shopping',
  simulation: 'simulation',
  seethrough: 'seethrough',
  'camera-translate': 'translation',
  translate: 'translation',
  live: 'live',
};
export function featureFor(path) {
  const key = path.toLowerCase().split('/')[1];
  return Object.hasOwn(routes, key) ? routes[key] : null;
}
let cached,
  until = 0;
export async function enforceSwitch(req, res, next) {
  const feature = featureFor(req.path);
  if (!feature || req.method !== 'POST' || !config.isSupabaseConfigured || process.env.NODE_ENV === 'test')
    return next();
  try {
    if (Date.now() > until) {
      const { data, error } = await getSupabaseAdmin()
        .from('luminous_switches')
        .select('name,enabled')
        .abortSignal(AbortSignal.timeout(2500));
      if (error) throw error;
      cached = new Map(data.map((x) => [x.name, x.enabled]));
      until = Date.now() + 15000;
    }
  } catch {
    until = Date.now() + 5000;
  }
  if (cached?.get(feature) === false)
    return next(new ApiError(403, 'FEATURE_DISABLED', 'This feature is temporarily paused by Luminous.'));
  next();
}

export async function presence(req, res, next) {
  try {
    const { token, sharing } = req.body || {};
    if (!req.user?.email_confirmed_at) return res.sendStatus(403);
    if (
      typeof sharing !== 'boolean' ||
      typeof token !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token)
    )
      return res.sendStatus(400);
    const country = req.get('x-vercel-ip-country');
    if (sharing && (!process.env.VERCEL || !/^[A-Z]{2}$/.test(country || '')))
      return res.status(422).json({ error: { message: 'Country unavailable on this connection.' } });
    const db = getSupabaseAdmin();
    const { error } = await (sharing
      ? db
          .from('luminous_presence')
          .upsert({ token, country, expires_at: new Date(Date.now() + 90000).toISOString() })
      : db.from('luminous_presence').delete().eq('token', token));
    if (error) throw Error('Presence unavailable');
    await db.from('luminous_presence').delete().lt('expires_at', new Date().toISOString());
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}
