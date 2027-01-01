import { useState, useEffect } from 'react';
import { apiFetch } from '../services/apiClient.js';
import { loadUserPreferences } from '../utils/preferences.js';
import { useAuth } from '../context/authContextValue.js';

export default function CountrySharing() {
  const { user } = useAuth();
  return user?.email_confirmed_at && !user.isLocal ? <Session key={user.id} /> : null;
}
function Session() {
  const [sharing, set] = useState(false),
    [message, tell] = useState('');
  useEffect(() => {
    const start = () => {
      if (!document.hidden && !loadUserPreferences().privateSession) {
        tell('');
        set(true);
      }
    };
    window.addEventListener('luminous:share-country', start);
    return () => window.removeEventListener('luminous:share-country', start);
  }, []);
  useEffect(() => {
    if (!sharing) return;
    const token = crypto.randomUUID();
    let ended = false;
    const send = (active) =>
      apiFetch('/api/presence', {
        method: 'POST',
        keepalive: true,
        body: JSON.stringify({ token, sharing: active }),
      });
    function tick() {
      if (document.hidden || loadUserPreferences().privateSession) {
        set(false);
        return;
      }
      send(true)
        .then(() => {
          if (ended) return send(false);
        })
        .catch(() => {
          if (!ended) {
            tell('Sharing unavailable. Check your connection or account.');
            set(false);
          }
        });
    }
    tick();
    const timer = setInterval(tick, 40000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      ended = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      send(false).catch(() => {});
    };
  }, [sharing]);
  if (!sharing && !message) return null;
  return (
    <button
      type="button"
      style={{
        position: 'fixed',
        top: 'calc(env(safe-area-inset-top) + 6px)',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        background: '#27224b',
        color: 'white',
        borderRadius: 24,
        padding: '10px 16px',
        width: 'max-content',
        maxWidth: '90%',
      }}
      onClick={() => {
        set(false);
        tell('');
      }}
    >
      {message ? message + ' · Dismiss' : 'Sharing country · Stop'}
    </button>
  );
}
