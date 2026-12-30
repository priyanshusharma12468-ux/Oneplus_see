import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {CircleCheck,MessageSquare,Scan,Sparkles,User} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {getApiBaseUrl} from '../services/apiClient.js';
import {dismissLimit,prepareLogin,refreshUsage,showLimit,snapshot,subscribe} from '../services/guestAccess.js';
import '../styles/guest.css';

export function GuestUsage({compact=false}){
  const {user}=useAuth();
  const guest=!user||user.isLocal||user.is_anonymous;
  const counts=useSyncExternalStore(subscribe,snapshot);
  useEffect(()=>{
    if(!guest)return;
    const update=()=>refreshUsage(getApiBaseUrl()).catch(()=>{});
    update();
    window.addEventListener('focus',update);
    return ()=>window.removeEventListener('focus',update);
  },[guest]);
  if(!guest||!counts)return null;
  const {scans,chats}=counts;
  if(compact)return <div className="guest-mini" role="status">
    <Scan size={14}/>{2-scans} {scans===1?'scan':'scans'} · <MessageSquare size={14}/>{6-chats} {chats===5?'message':'messages'} left
  </div>;
  return <section className="account-glass guest-card">
    <h2><User size={19}/>Guest access</h2>
    <label>Object scans <span>{scans} of 2 used</span><progress value={scans} max="2"/></label>
    <label>AI messages <span>{chats} of 6 used</span><progress value={chats} max="6"/></label>
    <button onClick={()=>showLimit('upgrade')}>Continue with email</button>
  </section>;
}

export function GuestSheet(){
  const {user,signOut}=useAuth();
  const [kind,setKind]=useState('');
  const dialog=useRef(null);
  const navigate=useNavigate();
  const location=useLocation();
  useEffect(()=>{
    function open(e){setKind(e.detail);dialog.current?.showModal()}
    window.addEventListener('luminous-limit',open);
    return ()=>window.removeEventListener('luminous-limit',open);
  },[]);
  function close(){dialog.current.close();dismissLimit();setKind('')}
  async function login(intent){
    prepareLogin();
    close();
    if(user?.isLocal)await signOut();
    navigate('/auth?intent='+intent+'&next='+encodeURIComponent(location.pathname));
  }
  const copy={scan:'You’ve used your two guest scans.',chat:'You’ve used your six guest messages.',live:'Live voice requires an account.',upgrade:'Save your discoveries across devices.'};
  return <dialog ref={dialog} className="guest-sheet" aria-labelledby="guest-title" onCancel={close}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <div>
      <Sparkles size={36}/>
      <h2 id="guest-title">Keep discovering.</h2>
      <p>{copy[kind]} Sign in or create a free account to continue.</p>
      <ul>{['Scan objects','Chat with Luminous AI','Keep available scans and chats'].map(text=><li key={text}><CircleCheck size={17}/>{text}</li>)}</ul>
      <button onClick={()=>login('create')}>Create Free Account</button>
      <button onClick={()=>login('signin')}>Sign In</button>
      <button onClick={close}>Maybe Later</button>
    </div>
  </dialog>;
}
