import { LuminousMark } from './LuminousMark.jsx';

export function TypingIndicator({ label = 'Luminous is thinking…' }) {
  return <div className="chat-bubble-row assistant" role="status">
    <span className="luminous-thinking"><LuminousMark size={36} lightweight state="thinking"/>{label}</span>
  </div>;
}
