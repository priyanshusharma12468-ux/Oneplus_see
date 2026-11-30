import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications.js';
import { MOTION_EASE } from '../utils/motion.js';

const ICON_MAP = {
  success: { Icon: CheckCircle2, color: 'var(--accent-success)' },
  error: { Icon: AlertCircle, color: 'var(--accent-danger)' },
  warning: { Icon: AlertCircle, color: 'var(--accent-warning)' },
  info: { Icon: Info, color: 'var(--accent-lens)' },
};

export function ToastContainer() {
  const { notifications, dismissNotification } = useNotifications();
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="true">
      <AnimatePresence initial={false}>
        {notifications.map((toast) => {
          const { Icon, color } = ICON_MAP[toast.type] || ICON_MAP.info;
          return (
            <motion.div
              key={toast.id}
              className="toast-item"
              initial={prefersReducedMotion ? false : { opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: MOTION_EASE }}
            >
              <Icon size={18} color={color} style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{toast.title}</div>
                {toast.message && (
                  <div style={{ color: 'var(--text-secondary)', marginTop: 2, fontSize: 12.5 }}>
                    {toast.message}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissNotification(toast.id)}
                className="btn btn-ghost btn-icon"
                aria-label="Dismiss notification"
                style={{ width: 28, height: 28, minHeight: 28 }}
              >
                <X size={14} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
