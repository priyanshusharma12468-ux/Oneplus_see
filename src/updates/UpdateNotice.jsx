import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, ArrowRight, X, CircleArrowUp } from 'lucide-react';
import { check, cached } from './client.js';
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
    <dialog ref={ref} className="release-offer" aria-labelledby="offer-title" onCancel={dismiss}>
      <button className="offer-close" aria-label="Dismiss update" onClick={dismiss}>
        <X size={20} />
      </button>
      <span className="offer-emblem">
        <ArrowUp size={30} />
      </span>
      <h2 id="offer-title">Software Update</h2>
      <strong>
        Luminous {release.version} is {release.mandatory ? 'required' : 'available'}
      </strong>
      <p>{release.notes}</p>
      <Link to="/settings/updates">
        View update <ArrowRight size={18} />
      </Link>
    </dialog>
  );
}

export default function UpdateNotice({ home = false }) {
  const { user } = useAuth();
  const [notice, set] = useState(null);
  useEffect(() => {
    let live = true;
    const stop = visibleRefresh(
      async () => {
        try {
          const { release } = await check({ announce: home && cached().notifications !== false });
          if (!live) return;
          set((old) =>
            release
              ? {
                  owner: user?.id,
                  release,
                  open:
                    home &&
                    (release.prompt ||
                      (old?.owner === user?.id && old?.release.id === release.id && old.open)),
                }
              : null,
          );
        } catch {
          if (live) set(null);
        }
      },
      60000,
      home ? 800 : 0,
    );
    return () => {
      live = false;
      stop();
    };
  }, [user?.id, home]);
  const current = notice?.owner === user?.id ? notice : null;
  if (home) return current?.open ? <Offer release={current.release} dismiss={() => set(null)} /> : null;
  return (
    <Link className="account-row account-glass" to="/settings/updates">
      <span className="account-badge offer-icon">
        <CircleArrowUp />
      </span>
      <span className="account-copy">
        <strong>Software Update</strong>
        <small aria-live="polite">
          {current
            ? 'Luminous ' + current.release.version + ' is available'
            : 'Version, updates and reminders'}
        </small>
      </span>
    </Link>
  );
}
