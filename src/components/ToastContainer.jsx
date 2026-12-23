import { Motion } from './Motion.jsx';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications.js';

const ICON_MAP = {
  success: { Icon: CheckCircle2, color: 'var(--accent-success)' },
  error: { Icon: AlertCircle, color: 'var(--accent-danger)' },
  warning: { Icon: AlertCircle, color: 'var(--accent-warning)' },
  info: { Icon: Info, color: 'var(--accent-lens)' },
};

export function ToastContainer() {
  const { notifications, dismissNotification } = useNotifications();

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="true">
      {notifications.map((toast) => {
        const { Icon, color } = ICON_MAP[toast.type] || ICON_MAP.info;
        return (
          <Motion
            key={toast.id}
            className="toast-item"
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
          </Motion>
        );
      })}
    </div>
  );
}
