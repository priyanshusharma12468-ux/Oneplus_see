import { useId, useLayoutEffect, useRef } from 'react';
import { play } from '../performance/animation.js';
import { useAnimationPerformance } from '../hooks/useAnimation.js';

function outline(radii) {
  const points = Array.from({ length: 16 }, (_, i) => {
    const angle = i * Math.PI / 8;
    const radius = radii[i % radii.length];
    return [32 + radius * Math.cos(angle), 32 + radius * Math.sin(angle)];
  });
  const midway = (a, b) => a.map((n, i) => (n + b[i]) / 2);
  const xy = point => point.map(n => n.toFixed(2)).join(' ');
  const curves = points.map((point, i) =>
    'Q' + xy(point) + ' ' + xy(midway(point, points[(i + 1) % points.length]))
  );
  return 'M' + xy(midway(points[15], points[0])) + curves.join('') + 'Z';
}

const sparkle = outline([14, 18, 33, 18]);
const bloom = outline([34, 10]);

export function AnimatedOseeSparkle({ size = 46, label = '', subtleText = false }) {

  const level = useAnimationPerformance();
  const icon = useRef(null);
  useLayoutEffect(() => {
    if (level !== 'high') return;
    const [star, flower] = icon.current.querySelectorAll('path');
    const timing = { duration:2400, iterations:Infinity, easing:'ease-in-out' };
    const a = play(star, [{opacity:1},{opacity:0},{opacity:1}], timing);
    const b = play(flower, [{opacity:0},{opacity:1},{opacity:0}], timing);
    return () => { a?.cancel(); b?.cancel(); };
  }, [level]);
  const gradient = useId();

  return (
    <div className="osee-live-sparkle-wrap" role="status" aria-live="polite">
      <svg ref={icon} width={size} height={size} viewBox="0 0 64 64" fill="none"
        className="osee-live-sparkle-svg" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="5%" y1="20%" x2="95%" y2="80%">
            <stop stopColor="#35caff" />
            <stop offset=".18" stopColor="#547aff" />
            <stop offset=".36" stopColor="#cf62ff" />
            <stop offset=".53" stopColor="#ff6287" />
            <stop offset=".72" stopColor="#ff792c" />
            <stop offset=".86" stopColor="#ffbf24" />
            <stop offset="1" stopColor="#20baff" />
          </linearGradient>
        </defs>
        <g stroke={'url(#' + gradient + ')'} strokeWidth="4.2" strokeLinejoin="round">
          <path d={sparkle} />
          <path d={bloom} opacity="0" />
        </g>
      </svg>
      {label && <span className="osee-live-sparkle-label"
        style={subtleText ? { color: '#b8bbc3' } : undefined}>{label}</span>}
    </div>
  );
}
