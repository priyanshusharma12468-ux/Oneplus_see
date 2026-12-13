import { Outlet, useLocation } from 'react-router-dom';
import { BottomNavigation } from './BottomNavigation.jsx';

export function AppShell() {
  const location = useLocation();
  const isChatRoute = location.pathname.startsWith('/chat');

  return (
    <div className="osee-app-stage">
      <div className="osee-app-frame">
        <main key={location.pathname.startsWith('/settings') ? location.pathname : 'app'} className={`osee-app-scroll ${isChatRoute ? 'osee-app-scroll--chat' : ''}`}>
          <Outlet />
        </main>
        <BottomNavigation />
      </div>
    </div>
  );
}
