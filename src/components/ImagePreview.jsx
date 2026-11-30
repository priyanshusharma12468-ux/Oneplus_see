import { motion, useReducedMotion } from 'framer-motion';
import { RefreshCw, Trash2 } from 'lucide-react';
import { MOTION_EASE } from '../utils/motion.js';

export function ImagePreview({
  src,
  alt = 'Selected scan image',
  scanning = false,
  onRetake,
  onRemove,
  aspectRatio = '4 / 3',
}) {
  const prefersReducedMotion = useReducedMotion();

  if (!src) return null;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.22, ease: MOTION_EASE }}
      className="scanner-stage"
      style={{ aspectRatio }}
    >
      <img src={src} alt={alt} className="scanner-preview-img" />

      <div className="scanner-corner tl" />
      <div className="scanner-corner tr" />
      <div className="scanner-corner bl" />
      <div className="scanner-corner br" />

      {scanning && !prefersReducedMotion && (
        <motion.div
          className="scanner-laser-line"
          initial={{ top: '12%' }}
          animate={{ top: ['12%', '86%', '12%'] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      {(onRetake || onRemove) && !scanning && (
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            right: 14,
            display: 'flex',
            gap: 8,
          }}
        >
          {onRetake && (
            <button
              type="button"
              onClick={onRetake}
              className="btn btn-secondary"
              style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}
            >
              <RefreshCw size={14} />
              <span>Retake</span>
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="btn btn-secondary"
              aria-label="Remove image"
              style={{ minHeight: 38, padding: '0 12px', color: 'var(--accent-danger)' }}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}
