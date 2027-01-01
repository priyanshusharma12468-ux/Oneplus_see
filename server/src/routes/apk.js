import { pipeline } from 'node:stream/promises';
import { getSupabaseAdmin } from '../config/supabase.js';

export const apkOrigin = 'https://osee-ai-jade.vercel.app';
export const apkBucket = 'luminous-release-apks';
export const apkHash = /^[a-f0-9]{64}$/;
export const apkMime = 'application/vnd.android.package-archive';

export async function readApk(hash, db = getSupabaseAdmin()) {
  if (!apkHash.test(hash)) throw Error('Invalid APK identifier');
  const { data, error } = await db.storage.from(apkBucket).createSignedUrl(hash + '.apk', 120);
  if (error || !data?.signedUrl) throw Error('APK unavailable');
  return fetch(data.signedUrl, { redirect: 'error', signal: AbortSignal.timeout(50000) });
}

// Build 3 downloads by digest without a bearer token. Never expose staged objects.
export async function deliverApk(req, res, db = getSupabaseAdmin(), open = readApk) {
  res.set('Cache-Control', 'private, no-store');
  const { hash } = req.params;
  if (!apkHash.test(hash)) return res.sendStatus(404);
  const { data, error } = await db.from('release_artifacts')
    .select('bytes,app_releases!inner(status,provider,platform)')
    .eq('sha256', hash).not('verified_at', 'is', null)
    .eq('app_releases.platform', 'android').eq('app_releases.provider', 'direct')
    .in('app_releases.status', ['rolling', 'stable']).limit(1);
  if (error) return res.sendStatus(503);
  if (!data?.length) return res.sendStatus(404);
  const upstream = await open(hash, db);
  if (upstream.status !== 200 || !upstream.body ||
      Number(upstream.headers.get('content-length')) !== Number(data[0].bytes)) {
    await upstream.body?.cancel();
    return res.sendStatus(502);
  }
  res.set({ 'Content-Type': apkMime, 'Content-Length': String(data[0].bytes),
    'Content-Disposition': 'attachment; filename="Luminous.apk"' });
  await pipeline(upstream.body, res);
}

export function downloadApk(req, res, next) {
  deliverApk(req, res).catch(next);
}
