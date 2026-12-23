import { LuminousMark } from './LuminousMark.jsx';

export function AnimatedOseeSparkle({state='processing', size=52, label='', subtleText=false}) {
  return <div className="osee-live-sparkle-wrap" role="status" aria-live="polite">
    <LuminousMark size={size} state={state}/>
    {label && <span className="osee-live-sparkle-label"
      style={subtleText ? {color:'var(--text-secondary)',textShadow:'none'} : undefined}>{label}</span>}
  </div>;
}
