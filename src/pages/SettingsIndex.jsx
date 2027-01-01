import {useEffect, useState} from 'react';
import UpdateNotice from '../updates/UpdateNotice.jsx';
import {SettingsHome} from '../components/SettingsViews.jsx';
import {useAnimation} from '../hooks/useAnimation.js';
import {loadUserPreferences} from '../utils/preferences.js';
import '../styles/account.css';

export default function SettingsIndex() {
  const panel = useAnimation('settings');
  const [prefs, setPrefs] = useState(loadUserPreferences);
  useEffect(() => {
    const update = event => setPrefs(event.detail);
    window.addEventListener('osee-prefs-changed', update);
    return () => window.removeEventListener('osee-prefs-changed', update);
  }, []);

  return <div ref={panel} data-reveal="settings" className="account-page prism-settings pref-page">
    <UpdateNotice/><SettingsHome prefs={prefs}/>
  </div>;
}
