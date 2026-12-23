import { LuminousMark } from './LuminousMark.jsx';

export function OseeLogo({ size=28, showWordmark=true }) {
  return <span className="luminous-thinking">
    <LuminousMark size={size}/>{showWordmark && <strong>Luminous</strong>}
  </span>;
}
