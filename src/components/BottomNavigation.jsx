import { motion, useReducedMotion } from 'framer-motion';
import { Clock, ScanLine, Settings, User } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Scan', icon: ScanLine, end: true },
  { to: '/history', label: 'History', icon: Clock },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function BottomNavigation() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <nav className="osee-minimal-nav" aria-label="Main navigation">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `osee-minimal-nav-item ${isActive ? 'active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <motion.span
                className={`osee-nav-icon-circle ${isActive ? 'active' : ''}`}
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { scale: isActive ? 1.06 : 1 }
                }
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              >
                <Icon size={isActive ? 18 : 20} strokeWidth={isActive ? 2.25 : 2} />
              </motion.span>
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
