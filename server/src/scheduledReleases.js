// Run from a trusted scheduled worker with the same isolated server environment.
// Nothing is scheduled by default. Each schedule requires a confirmed, fresh OTP.
import { getSupabaseAdmin } from './config/supabase.js';
import { read, verifyArtifact } from './routes/releases.js';

if (process.env.RELEASE_DISTRIBUTION !== 'enabled' || process.env.RELEASE_SCHEDULER !== 'enabled') {
  throw Error('Scheduled distribution is disabled');
}
const db = getSupabaseAdmin();
const due = await read(
  db
    .from('app_releases')
    .select('*,artifact:release_artifacts(*)')
    .eq('status', 'scheduled')
    .lte('scheduled_at', new Date().toISOString())
    .limit(20),
);
for (const release of due) {
  const { id, revision } = release;
  const [schedule] = await read(
    db
      .from('admin_audit_logs')
      .select('administrator')
      .eq('release_id', id)
      .eq('action', 'schedule')
      .order('id', { ascending: false })
      .limit(1),
  );
  let verified = false;
  try {
    if (
      !schedule ||
      !process.env.RELEASE_ADMIN_IDS?.split(',')
        .map((x) => x.trim())
        .includes(schedule.administrator)
    )
      throw Error('Approval expired');
    await verifyArtifact(release);
    verified = true;
  } catch {
    process.exitCode = 1;
  }
  try {
    await read(
      db.rpc('release_change', {
        admin_id: null,
        op: verified ? 'start' : 'fail',
        d: {
          id,
          revision,
          verified,
          reason: verified
            ? 'Scheduled start'
            : 'Scheduled approval or artifact verification failed. Review before creating a new release.',
        },
      }),
    );
    console.log(id, verified ? 'started' : 'failed');
  } catch {
    console.error(id, 'Scheduled change rejected. Check the release revision and provider.');
    process.exitCode = 1;
  }
}
