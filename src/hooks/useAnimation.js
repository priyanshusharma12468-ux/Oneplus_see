import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { animationQuality, reveal, subscribeAnimation } from '../performance/animation.js';

export function useAnimationPerformance() {
  return useSyncExternalStore(subscribeAnimation, animationQuality, animationQuality);
}

export function useAnimation(kind, trigger) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const animation = reveal(ref.current, kind);
    return () => animation?.cancel();
  }, [kind, trigger]);
  return ref;
}
