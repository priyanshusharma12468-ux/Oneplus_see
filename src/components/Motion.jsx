import { useLayoutEffect, useRef, useState } from 'react';
import { play, reveal } from '../performance/animation.js';
import { useAnimation } from '../hooks/useAnimation.js';

export function Motion({ as: Tag = 'div', effect = 'panel', trigger, ...props }) {
  const ref = useAnimation(effect, trigger);
  return <Tag ref={ref} data-reveal={effect} {...props} />;
}

export function Presence({ show, effect = 'menu', children, ...props }) {
  const ref = useRef(null);
  const [mounted, setMounted] = useState(Boolean(show));
  if (show && !mounted) setMounted(true);
  useLayoutEffect(() => {
    if (!mounted) return;
    const node = ref.current;
    const animation = reveal(node, effect, !show);
    const panel = node.firstElementChild;
    const inner = effect === 'fade' && panel?.matches('.modal-card,.sheet-panel')
      ? reveal(panel, panel.matches('.sheet-panel') ? 'sheet' : 'panel', !show) : null;
    let active = true;
    if (!show) {
      const finish = () => { if (active) setMounted(false); };
      if (animation) {
        animation.onfinish = finish;
        animation.oncancel = finish;
      } else queueMicrotask(finish);
    }
    return () => {
      active = false;
      animation?.cancel();
      inner?.cancel();
    };
  }, [show, mounted, effect]);
  if (!mounted) return null;
  return <div ref={ref} inert={!show} data-reveal={effect} {...props}>{typeof children === 'function' ? children() : children}</div>;
}

export function ModeTrack({ start, children }) {
  const ref = useRef(null);
  const previous = useRef(start);
  const transform = 'translateX(' + (-50 * start) + '%)';
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = start;
    if (from === start) return;
    const animation = play(ref.current, [{ transform:'translateX(' + (-50 * from) + '%)' }, {transform}]);
    return () => animation?.cancel();
  }, [start, transform]);
  return <div className="mode-track" ref={ref} style={{transform}}>{children}</div>;
}
