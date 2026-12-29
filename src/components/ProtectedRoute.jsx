import {Navigate,useLocation} from 'react-router-dom';
import {useAuth} from '../context/authContextValue.js';

export function ProtectedRoute({children}){
  const {session}=useAuth();
  const {pathname}=useLocation();
  return session?.access_token&&!session.user.isLocal?children:<Navigate replace to={'/auth?next='+encodeURIComponent(pathname)}/>;
}
