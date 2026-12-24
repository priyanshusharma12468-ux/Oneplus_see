import AskVoice from '../live/AskVoice.jsx';
import { StatusMark } from './LuminousMark.jsx';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BottomNavigation } from './BottomNavigation.jsx';

export function AppShell() {
  const navigate=useNavigate();
  const location = useLocation();
  const isChatRoute = location.pathname.startsWith('/chat');

  const library = ['/history','/library','/profile'].includes(location.pathname);
  const settings = location.pathname.startsWith('/settings') || location.pathname==='/profile/intelligence';
  return (
    <div className="osee-app-stage">
      <div className={library || settings ? "osee-app-frame prism" : "osee-app-frame"}>
        {library &&
          <div className="luminous-ask-bar">
            <StatusMark state="idle"/>
            <Link to="/chat">Ask Luminous</Link>
            <AskVoice key={location.pathname} onText={text=>navigate('/chat?q='+encodeURIComponent(text))}/>
          </div>}
        <main key={settings || library ? location.pathname : 'app'} className={`osee-app-scroll ${isChatRoute ? 'osee-app-scroll--chat' : ''}`}>
          <Outlet />
        </main>
        <BottomNavigation />
      </div>
    </div>
  );
}
