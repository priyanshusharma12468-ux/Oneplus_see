export function unrestricted(r) {
  const { order, minAge, maxAge, cap } = r.rules;
  return r.channel === 'stable' && r.percent === 100 && order === 'random' &&
    minAge === 0 && maxAge == null && cap == null && ['native', 'web'].includes(r.kind);
}

export function audienceSummary(r, audience) {
  if (!audience || !unrestricted(r)) return null;
  const checks = audience.checks.filter(d => d.platform === r.platform && d.provider === r.provider);
  const matches = d => d.code < r.code && d.code >= r.rules.minBuild && d.code <= r.rules.maxBuild;
  const signed = checks.filter(d => !d.guest);
  return {
    verified: audience.verified,
    compatible: signed.filter(matches).length,
    current: signed.filter(d => d.code >= r.code).length,
    unknown: audience.verified - signed.length,
    incompatible: signed.filter(d => d.code < r.code && !matches(d)).length,
    guests: checks.filter(d => d.guest && matches(d)).length,
  };
}

export function publicApk(r) {
  if (!unrestricted(r) || !['rolling', 'stable'].includes(r.status) || r.platform !== 'android' ||
      r.provider !== 'direct' || !r.artifact?.verified_at || !/^[a-f0-9]{64}$/.test(r.artifact.sha256)) return null;
  const url = 'https://osee-ai-jade.vercel.app/releases/' + r.artifact.sha256 + '.apk';
  return r.artifact.url === url ? url : null;
}
