import { motion, useReducedMotion } from 'framer-motion';
import { chatMessageVariants } from '../utils/motion.js';

export function ChatMessage({ message }) {
  const prefersReducedMotion = useReducedMotion();
  const isUser = message.role === 'user';

  return (
    <motion.div
      variants={prefersReducedMotion ? undefined : chatMessageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      className={`chat-bubble-row ${isUser ? 'user' : 'assistant'}`}
    >
      <div className="chat-bubble">{message.content}</div>
      {message.created_at && (
        <span style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4, paddingInline: 4 }}>
          {new Date(message.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      )}
    </motion.div>
  );
}
