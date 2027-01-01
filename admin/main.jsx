import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {createClient} from '@supabase/supabase-js';
import {ShieldCheck} from 'lucide-react';
import {setAuthTokenGetter} from '../src/services/apiClient.js';
import {setOwner} from '../src/utils/identity.js';
import ControlCentre from '../src/updates/ControlCentre.jsx';
import '../src/styles/tokens.css';
import './style.css';

const {auth}=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY,{
  auth:{detectSessionInUrl:false,storage:sessionStorage,storageKey:'luminous-admin-session'}
});

function Admin(){
  const [account,setAccount]=useState(undefined);
  const [email,setEmail]=useState('');
  const [sent,setSent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    const {data}=auth.onAuthStateChange((event,session)=>{
      setOwner(session?.user.id);
      setAuthTokenGetter(async()=>session?.access_token);
      setAccount(session?.user.id||null);
      if(event==='SIGNED_OUT'){setSent(false);setNotice('');}
    });
    return ()=>data.subscription.unsubscribe();
  },[]);
  async function submit(event){
    event.preventDefault();
    if(busy)return;
    setBusy(true);
    const token=new FormData(event.currentTarget).get('code');
    try{
      const result=sent?await auth.verifyOtp({email,token,type:'email'}):
        await auth.signInWithOtp({email,options:{shouldCreateUser:false}});
      if(result.error)throw result.error;
      setSent(true);
      setNotice('Enter the six-digit code sent to your email.');
    }catch(error){
      setNotice(error.status===429?'Wait a minute before trying again.':sent?'Check the code or request a new one.':'Unable to send a code. Check the account and try again.');
    }finally{setBusy(false);}
  }
  if(account)return <ControlCentre key={account} signOut={()=>auth.signOut({scope:'local'})}/>;
  return <main className="release-ui admin-login"><form onSubmit={submit}>
    <ShieldCheck size={36} color="#244fa5"/><strong>Luminous</strong>
    <h1>Control Centre</h1>
    <label>Administrator email<input required type="email" autoComplete="email" readOnly={sent}
      value={email} onChange={event=>setEmail(event.target.value.trim())}/></label>
    {sent&&<label>Sign-in code<input required name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}/></label>}
    <span role="status">{notice}</span>
    <button className="primary" disabled={busy||account===undefined}>{busy?'Please wait…':sent?'Verify and sign in':'Send sign-in code'}</button>
    {sent&&<button type="button" disabled={busy} onClick={()=>{setSent(false);setNotice('');}}>Change email or request another code</button>}
  </form></main>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Admin/></BrowserRouter>);
