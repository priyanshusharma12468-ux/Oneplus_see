import { unzipSync, strFromU8 } from 'fflate';

export function readApkVersion(buffer) {
  const config = 'assets/capacitor.config.json';
  const manifest = 'assets/public/version.json';
  try {
    const files = unzipSync(new Uint8Array(buffer), {
      filter: entry => [config, manifest].includes(entry.name) &&
        entry.originalSize <= 16384 && entry.size <= 16384,
    });
    if (JSON.parse(strFromU8(files[config])).appId !== 'com.priyanshusharma.luminous')
      throw Error();
    const { version, code, bundle, protocol } = JSON.parse(strFromU8(files[manifest]));
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version) ||
        typeof bundle !== 'string' || !/^[\w.-]{1,64}$/.test(bundle) ||
        !Number.isSafeInteger(code) || code < 2 || !Number.isSafeInteger(protocol) || protocol < 1)
      throw Error();
    return { version, code, bundle, protocol };
  } catch {
    throw Error('Choose a Luminous APK with valid embedded build information.');
  }
}

export function androidDraft(build, releases) {
  const older = releases.filter(r => r.provider === 'direct' && r.platform === 'android' &&
    r.kind === 'native' && r.status === 'stable' && r.code < build.code);
  const previous = older.sort((a,b) => b.code - a.code)[0];
  const minBuild = Math.min(3, build.code - 1);
  return {
    ...build, previous: previous?.id || '', minBuild, maxBuild: build.code - 1,
    reason: 'Optional Android update for compatible direct installations.',
    notes: 'Luminous ' + build.version + ' · Android build ' + build.code,
  };
}
