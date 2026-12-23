// roundness, fold, lemniscate, travelling wave, speed, scan, heat, pulse
export const states = {
  idle:        ['Ready',                [0,.04,0,.03,.38,0,0,0]],
  listening:   ['Listening',            [.18,.1,0,.14,1.4,0,0,0]],
  scanning:    ['Camera active',        [.34,.1,0,.12,.8,1,0,0]],
  recognizing: ['Recognizing objects',  [.37,.68,0,.35,1.2,.65,0,0]],
  thinking:    ['Thinking',             [.45,.92,.38,.3,1.55,0,0,0]],
  processing:  ['Processing',           [.68,.63,.52,.56,2.2,.4,0,0]],
  generating:  ['Building a 3D model',  [.95,.85,.12,.2,1.5,.65,0,0]],
  translating: ['Translating',          [.3,.1,.08,.84,1.25,0,0,0]],
  comparing:   ['Comparing objects',    [.6,.16,1,.14,.9,0,0,0]],
  completed:   ['Complete',             [0,0,0,0,.55,0,0,1]],
  error:       ['Something went wrong', [.06,.14,0,.13,.6,0,1,0]],
};

export function cameraState({analyzing, mode, cameraActive, translationState, analysisError, stageLabel}) {
  if (analysisError) return 'error';
  if (analyzing) {
    if (mode === 'compare') return 'comparing';
    return /understand|identify|recogniz|vision/i.test(stageLabel) ? 'recognizing' : 'processing';
  }
  if (!cameraActive) return 'idle';
  if (mode === 'translate' && translationState === 'live') return 'translating';
  return 'scanning';
}
