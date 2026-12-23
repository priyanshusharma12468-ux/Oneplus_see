import { Motion } from './Motion.jsx';
import { Clock, ScanLine, Settings, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Scan', icon: ScanLine, end: true },
  { to: '/history', label: 'History', icon: Clock },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function BottomNavigation() {
  const {pathname}=useLocation();
  const current=pathname==='/profile/intelligence'?'/settings':pathname==='/library'?'/history':pathname;
  return (
    <Motion as="nav" className="osee-minimal-nav" aria-label="Main navigation">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => {
        const active=end ? current===to : current===to || current.startsWith(to+'/');
        return (
          <Link key={to} to={to} aria-current={active?'page':undefined}
            className={`osee-minimal-nav-item ${active ? 'active' : ''}`}>
            <Motion as="span" effect="select" trigger={active}
              className={`osee-nav-icon-circle ${active ? 'active' : ''}`}>
              <Icon size={20} strokeWidth={active ? 2.25 : 1.9} />
            </Motion>
            <span>{label}</span>
          </Link>
        );
      })}
    </Motion>
  );
}
