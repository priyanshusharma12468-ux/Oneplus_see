import { Motion } from './Motion.jsx';
import { House, LayoutGrid, Bookmark, Settings } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const routes = {
  '/home': () => import('../personal/Home.jsx'),
  '/tools': () => import('../personal/Home.jsx'),
  '/history': () => import('../pages/LibraryPage.jsx'),
  '/settings': () => import('../pages/SettingsIndex.jsx'),
};

function preload(to) {
  routes[to]?.().catch(() => { /* Leave errors to the route boundary. */ });
}

const NAV_ITEMS = [
  { to:'/home', label:'Home', icon:House, tone:'gold', end:true },
  { to:'/history', label:'Library', icon:Bookmark, tone:'violet' },
  { to:'/tools', label:'Tools', icon:LayoutGrid, tone:'blue' },
  { to: '/settings', label: 'Settings', icon: Settings, tone:'pink' },
];

export function BottomNavigation({home=false}) {
  const {pathname}=useLocation();
  const current=pathname==='/'?'/home':pathname==='/profile/intelligence'?'/settings':pathname==='/library'?'/history':pathname;
  if(home)return <nav className="explorer-nav" aria-label="Main navigation">{NAV_ITEMS.map(({to,label,icon:Icon})=>
    <Link key={to} onPointerDown={()=>preload(to)} onFocus={()=>preload(to)} to={to} aria-current={to===current?"page":undefined} onClick={e=>{if(to===current){e.preventDefault();document.getElementById("explorer-top")?.scrollTo(0,0)}}}><Icon/>{label}</Link>)}</nav>;
  return (
    <Motion as="nav" className="osee-minimal-nav" aria-label="Main navigation">
      {NAV_ITEMS.map(({ to, label, icon: Icon, tone, end }) => {
        const active=end ? current===to : current===to || current.startsWith(to+'/');
        return (
          <Link key={to} onPointerDown={()=>preload(to)} onFocus={()=>preload(to)} data-tone={tone} to={to} aria-current={active?'page':undefined}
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
