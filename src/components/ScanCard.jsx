import { motion, useReducedMotion } from 'framer-motion';
import { Bookmark, Eye, Trash2 } from 'lucide-react';
import { cardVariants } from '../utils/motion.js';

export function ScanCard({
  scan,
  layout = 'grid',
  isSaved = false,
  onOpen,
  onToggleSave,
  onDelete,
}) {
  const prefersReducedMotion = useReducedMotion();
  const formattedDate = scan.createdAt
    ? new Date(scan.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })
    : '';

  return (
    <motion.article
      variants={prefersReducedMotion ? undefined : cardVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
      className={`card card-interactive scan-card ${layout === 'list' ? 'scan-card-list' : ''}`}
    >
      <button
        type="button"
        onClick={() => onOpen?.(scan)}
        className="scan-card-thumb"
        aria-label={`Open ${scan.title}`}
      >
        {scan.imageUrl ? (
          <img src={scan.imageUrl} alt={scan.title} loading="lazy" />
        ) : (
          <Eye size={24} color="var(--text-tertiary)" />
        )}
      </button>

      <div className="scan-card-body">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span className="pill-badge" style={{ textTransform: 'capitalize' }}>
            {scan.category || 'general'}
          </span>
          {scan.isSample ? (
            <span className="pill-badge pill-badge-warning">Sample</span>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{formattedDate}</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpen?.(scan)}
          style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4 }}
        >
          <h3 className="scan-card-title">{scan.title}</h3>
          <p className="scan-card-summary">{scan.summary}</p>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 4 }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onOpen?.(scan)}
            style={{ minHeight: 34, padding: '0 10px', fontSize: 12.5 }}
          >
            View details
          </button>

          <div style={{ display: 'flex', gap: 4 }}>
            {onToggleSave && !scan.isSample && (
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => onToggleSave(scan)}
                aria-label={isSaved ? 'Remove from saved' : 'Save scan'}
                style={{ width: 34, height: 34, minHeight: 34 }}
              >
                <Bookmark
                  size={15}
                  fill={isSaved ? 'currentColor' : 'none'}
                  color={isSaved ? 'var(--accent-lens)' : 'currentColor'}
                />
              </button>
            )}
            {onDelete && !scan.isSample && (
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => onDelete(scan)}
                aria-label={`Delete ${scan.title}`}
                style={{ width: 34, height: 34, minHeight: 34, color: 'var(--text-tertiary)' }}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
}
