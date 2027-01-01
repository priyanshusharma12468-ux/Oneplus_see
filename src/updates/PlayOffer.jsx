import { registerPlugin } from '@capacitor/core';
import { useEffect, useState } from 'react';
const play = registerPlugin('PlayUpdates');
export default function PlayOffer() {
  const [offer, set] = useState(null),
    [status, tell] = useState('');
  useEffect(() => {
    let live = true;
    const reload = () =>
      play
        .check({})
        .then((next) => {
          if (live) set(next);
        })
        .catch(() => {
          if (live) tell('Google Play could not verify this installation.');
        });
    const listener = play.addListener('state', (event) => {
      if (event.stopped) tell('Update stopped. Try again in Google Play.');
      if (event.percent != null) tell('Downloading · ' + event.percent + '%');
      if (event.ready) {
        tell('Download complete');
        reload();
      }
    });
    reload();
    window.addEventListener('focus', reload);
    return () => {
      live = false;
      window.removeEventListener('focus', reload);
      listener.then((h) => h.remove()).catch(() => {});
    };
  }, []);
  return (
    <article className="account-glass">
      <h2>Google Play</h2>
      <p>
        {offer?.available
          ? 'Build ' + offer.code + ' available'
          : offer
            ? 'No update offered by Google Play.'
            : ''}
      </p>
      {offer?.available && (
        <button
          onClick={() =>
            play.check({ start: true, code: offer.code }).catch(() => tell('Check again in Google Play.'))
          }
        >
          {offer.ready
            ? 'Restart and install'
            : offer.immediate
              ? 'Start priority update'
              : 'Download with Google Play'}
        </button>
      )}
      <span role="status">{status}</span>
    </article>
  );
}
