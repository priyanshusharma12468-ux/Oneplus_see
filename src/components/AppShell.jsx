import { StatusMark } from './LuminousMark.jsx';
import { ArrowUpRight } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { BottomNavigation } from './BottomNavigation.jsx';

export function AppShell() {
  const location = useLocation();
  const isChatRoute = location.pathname.startsWith('/chat');

  return (
    <div className="osee-app-stage">
      <div className="osee-app-frame">
        {['/history','/library','/profile'].includes(location.pathname) &&
          <div className="luminous-ask-bar">
            <StatusMark state="idle"/>
            <Link to="/chat">Ask Luminous<ArrowUpRight size={18} aria-hidden="true"/></Link>
          </div>}
        <main key={location.pathname.startsWith('/settings') ? location.pathname : 'app'} className={`osee-app-scroll ${isChatRoute ? 'osee-app-scroll--chat' : ''}`}>
          <Outlet />
        </main>
        <BottomNavigation />
      </div>
    </div>
  );
}
