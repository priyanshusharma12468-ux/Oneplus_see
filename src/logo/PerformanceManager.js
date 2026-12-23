export function renderTier(level, constrained, device=navigator) {
  if (constrained || !['high','balanced'].includes(level) || device.connection?.saveData ||
      device.deviceMemory<=2 || device.hardwareConcurrency<=2) return 'svg';
  return level==='high' && !(device.hardwareConcurrency<6 || device.deviceMemory<4) ? 'ultra' : 'balanced';
}

// Monitor display intervals separately from deliberately capped logo frames.
export function frameGuard() {
  let previous, slow=0, costly=0;
  return (now,cost=0) => {
    if (previous!==undefined) slow=now-previous>24 ? slow+1 : Math.max(0,slow-1);
    previous=now;
    if (cost) costly=cost>5 ? costly+1 : Math.max(0,costly-1);
    return slow>=12 || costly>=5;
  };
}
