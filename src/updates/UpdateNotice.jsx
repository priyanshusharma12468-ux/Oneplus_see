import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { check, cached } from './client.js';
import { useAuth } from '../context/authContextValue.js';
export default function UpdateNotice() {
  const [notice, set] = useState();
  const { user } = useAuth();
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      if (!document.hidden && navigator.onLine && cached().notifications !== false)
        check({ announce: true })
          .then(({ release }) => {
            if (live && release?.prompt) set({ release, owner: user?.id });
          })
          .catch(() => {});
    }, 800);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [user?.id]);
  if (!notice || notice.owner !== user?.id) return null;
  const r = notice.release;
  return (
    <Link className="account-row account-glass" to="/settings/updates">
      <span className="account-copy">
        <strong>
          {r.mandatory
            ? 'Compatibility update'
            : r.channel === 'priority'
              ? 'Early access'
              : 'Update available'}{' '}
          · {r.version}
        </strong>
        <small>View release notes and update options</small>
      </span>
    </Link>
  );
}
