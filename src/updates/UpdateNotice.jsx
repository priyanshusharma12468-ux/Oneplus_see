import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUp, ArrowRight, X, CircleArrowUp } from 'lucide-react';
import { check } from './client.js';
import { useAuth } from '../context/authContextValue.js';
import { visibleRefresh } from '../../shared/visibleRefresh.js';
import './notice.css';

function Offer({ release, dismiss }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="release-offer" aria-labelledby="offer-title" onCancel={dismiss}
      onKeyDown={e => { if (e.key === 'Escape') dismiss(); }}>
      <button className="offer-close" aria-label="Dismiss update" onClick={dismiss}>
        <X size={20} />
      </button>
      <span className="offer-emblem">
        <ArrowUp size={30} />
      </span>
      <h2 id="offer-title">Software Update</h2>
      <strong>
        Luminous {release.version}{release.kind === 'native' && ` · Build ${release.code}`} is {release.mandatory ? 'required' : 'available'}
      </strong>
      <p>{release.notes}</p>
      <Link to="/settings/updates" onClick={dismiss}>
        View update <ArrowRight size={18} />
      </Link>
    </dialog>
  );
}

const AvailableUpdate = createContext(null);

export function UpdateMonitor({ children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const reviewing = pathname.replace(/\/$/, '') === '/settings/updates';
  const [notice, set] = useState(null);
  useEffect(() => {
    if (reviewing) return;
    let live = true, request;
    const stop = visibleRefresh(
      async () => {
        request = new AbortController();
        const timeout = setTimeout(() => request.abort(), 15000);
        try {
          const { release, notifications } = await check({ announce: true }, request.signal);
          if (!live) return;
          set((old) =>
            release
              ? {
                  owner: user?.id,
                  release,
                  open:
                    notifications && (release.mandatory || !release.skipped) &&
                    (release.prompt ||
                      (old?.owner === user?.id && old?.release.id === release.id && old.open)),
                }
              : null,
          );
        } catch {
          if (live) set(null);
        } finally {
          clearTimeout(timeout);
        }
      },
      60000, 300,
    );
    return () => {
      live = false;
      request?.abort();
      stop();
    };
  }, [user?.id, reviewing]);
  const current = notice?.owner === user?.id ? notice : null;
  return (
    <AvailableUpdate.Provider value={current?.release}>
      {children}
      {!reviewing && current?.open && <Offer release={current.release}
        dismiss={() => set(old => old && { ...old, open: false })} />}
    </AvailableUpdate.Provider>
  );
}

export default function UpdateNotice() {
  const current = useContext(AvailableUpdate);
  return (
    <Link className="account-row account-glass" to="/settings/updates">
      <span className="account-badge offer-icon">
        <CircleArrowUp />
      </span>
      <span className="account-copy">
        <strong>Software Update</strong>
        <small aria-live="polite">
          {current
            ? 'Luminous ' + current.version + (current.kind === 'native' ? ` · Build ${current.code}` : '') + ' is available'
            : 'Version, updates and reminders'}
        </small>
      </span>
    </Link>
  );
}
