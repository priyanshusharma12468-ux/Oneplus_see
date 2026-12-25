import { motion, useReducedMotion } from 'framer-motion';
import { Check, Copy, Sparkles } from 'lucide-react';
import { memo,useState } from 'react';
import { chatMessageVariants } from '../utils/motion.js';
import { AdaptiveAnswer } from '../interfaces/AdaptiveAnswer.jsx';

export const ChatMessage=memo(function ChatMessage({message,question,image}) {
  const prefersReducedMotion = useReducedMotion();
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (isUser) {
    return (
      <motion.div
        variants={prefersReducedMotion ? undefined : chatMessageVariants}
        initial={prefersReducedMotion ? false : 'initial'}
        animate="animate"
        className="chat-bubble-row user"
      >
        {message.imageUrl && (
          <img
            src={message.imageUrl}
            alt="Attached photo"
            style={{
              maxWidth: 190,
              maxHeight: 190,
              borderRadius: 16,
              objectFit: 'cover',
              marginBottom: 6,
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-xs)',
            }}
          />
        )}
        <div className="chat-bubble">{message.content}</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={prefersReducedMotion ? undefined : chatMessageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      className="ai-response-card"
    >
      <div className="ai-response-meta">
        <span className="ai-response-brand">
          <Sparkles size={13} color="var(--accent-lens)" />
          <span>Luminous AI</span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="ai-copy-btn"
          aria-label="Copy response"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <AdaptiveAnswer answer={message.content} question={question} images={[image]} id={message.id} output={message.metadata?.output} sources={message.metadata?.sources}/>
    </motion.div>
  );
});
