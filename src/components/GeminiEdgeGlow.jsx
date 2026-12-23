import { Presence } from './Motion.jsx';

export function GeminiEdgeGlow({ active }) {
  return (
    <Presence show={active} effect="fade"
      className="osee-edge-glow"
      aria-hidden="true"
    >
      <div className="osee-edge-glow-halo">
        <div className="osee-edge-glow-ring" />
      </div>
      <div className="osee-edge-glow-ring" />
    </Presence>
  );
}
