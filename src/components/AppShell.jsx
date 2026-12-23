import { StatusMark } from './LuminousMark.jsx';
import { Camera, Clock, Settings, User } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { BottomNavigation } from './BottomNavigation.jsx';

export function AppShell() {
  const location = useLocation();
  const isChatRoute = location.pathname.startsWith('/chat');

  const library = ['/history','/library','/profile'].includes(location.pathname);
  const profile = location.pathname==='/profile';
  return (
    <div className="osee-app-stage">
      <div className={library ? "osee-app-frame prism" : "osee-app-frame"}>
        {library &&
          <div className="luminous-ask-bar">
            <StatusMark state="idle"/>
            <Link to="/chat">Ask Luminous</Link>
            <nav aria-label="Quick access">
              <Link to="/" aria-label="Camera"><Camera/></Link>
              <Link to={profile?'/history':'/profile'} aria-label={profile?'History':'Profile'}>{profile?<Clock/>:<User/>}</Link>
              <Link to="/settings" aria-label="Settings"><Settings/></Link>
            </nav>
          </div>}
        <main key={location.pathname.startsWith('/settings') ? location.pathname : library ? location.pathname : 'app'} className={`osee-app-scroll ${isChatRoute ? 'osee-app-scroll--chat' : ''}`}>
          <Outlet />
        </main>
        {!library && <BottomNavigation />}
      </div>
    </div>
  );
}
