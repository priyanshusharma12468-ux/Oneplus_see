import { useCallback, useMemo, useState } from 'react';
import { NotificationContext } from './notificationContextValue.js';

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);

  const dismissNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ title, message = '', type = 'info', duration = 4200 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setNotifications((prev) => [...prev.slice(-3), { id, title, message, type }]);

      if (duration > 0) {
        setTimeout(() => {
          dismissNotification(id);
        }, duration);
      }
      return id;
    },
    [dismissNotification]
  );

  const value = useMemo(
    () => ({
      notifications,
      notify,
      dismissNotification,
    }),
    [notifications, notify, dismissNotification]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
