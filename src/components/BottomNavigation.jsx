import { Motion } from './Motion.jsx';
import { Clock, ScanLine, Settings, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/scan', label: 'Scan', icon: ScanLine, tone:'blue', end: true },
  { to: '/history', label: 'History', icon: Clock, tone:'violet' },
  { to: '/profile', label: 'Profile', icon: User, tone:'green' },
  { to: '/settings', label: 'Settings', icon: Settings, tone:'pink' },
];

export function BottomNavigation() {
  const {pathname}=useLocation();
  const current=pathname==='/profile/intelligence'?'/settings':pathname==='/library'?'/history':pathname;
  return (
    <Motion as="nav" className="osee-minimal-nav" aria-label="Main navigation">
      {NAV_ITEMS.map(({ to, label, icon: Icon, tone, end }) => {
        const active=end ? current===to : current===to || current.startsWith(to+'/');
        return (
          <Link key={to} data-tone={tone} to={to} aria-current={active?'page':undefined}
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
