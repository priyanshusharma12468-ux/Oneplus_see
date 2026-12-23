import { Motion } from './Motion.jsx';
import { Clock, ScanLine, Settings, User } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Scan', icon: ScanLine, end: true },
  { to: '/history', label: 'History', icon: Clock },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function BottomNavigation() {
  return (
    <Motion as="nav" className="osee-minimal-nav" aria-label="Main navigation">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `osee-minimal-nav-item ${isActive ? 'active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <Motion as="span" effect="select" trigger={isActive}
                className={`osee-nav-icon-circle ${isActive ? 'active' : ''}`}
              >
                <Icon size={isActive ? 18 : 20} strokeWidth={isActive ? 2.25 : 2} />
              </Motion>
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </Motion>
  );
}
