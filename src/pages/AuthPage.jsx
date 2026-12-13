import {useState} from 'react';
import {Link,useNavigate,useSearchParams,Navigate} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Eye,EyeOff,Sparkles} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import '../styles/account.css';

export default function AuthPage(){
  const {user,authenticate}=useAuth();
  const navigate=useNavigate();
  const [query]=useSearchParams();
  const [mode,setMode]=useState(query.has('new')?'signup':'signin');
  const [show,setShow]=useState(false);
  const [local,setLocal]=useState(true);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const signup=mode==='signup';
  const email=mode==='email';
  if(user) return <Navigate replace to="/profile"/>;
  async function submit(e){
    e.preventDefault();
    if(busy) return;
    const values=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);setError('');
    try{
      await authenticate(mode,values,local);
      navigate('/profile',{replace:true});
    }catch(err){
      if(err.code==='SUPABASE_NOT_CONFIGURED'){
        setError('Accounts are not configured on this site yet. You can still use the camera as a guest.');
      }else{
        setError(err.status===503?'Account service unavailable. Please try again later.':err.message || 'Could not sign in. Try again.');
      }
    }
    finally{setBusy(false);}
  }
  function switchMode(next){setMode(next);setError('');setShow(false);}
  return <main className="identity-screen">
    <section className="identity-panel account-glass">
      <Link to="/profile"><ArrowLeft size={17}/> Profile</Link>
      <div className="identity-mark"><Sparkles/> Luminous AI</div>
      <h1>{signup?'Create your ID':'Welcome back'}</h1>
      <div className="identity-location" role="group" aria-label="Account type">
        {[true,false].map(value=><button key={String(value)} disabled={busy} aria-pressed={local===value}
          onClick={()=>{setLocal(value);switchMode(email?'signin':mode);}}>
          {value?'This browser':'Online'}
        </button>)}
      </div>
      <p>{local?'Your account and preferences stay in this browser. Clearing site data removes them. AI scans still use online services.':
        signup?'Choose a unique username for your collection.':'Sign in to your online account.'}</p>
      <form onSubmit={submit} key={mode+local}>
        {signup && <label>Display name<input name="fullName" autoComplete="name" maxLength={60} required placeholder="Your name"/></label>}
        <label>{email?'Email':'Username'}
          <input autoComplete="username" autoCapitalize="none" spellCheck={false} name={email?'email':'username'}
            type={email?'email':'text'} required minLength={3} maxLength={email?254:32}
            placeholder={email?'you@example.com':'priya_24'} pattern={email?undefined:'(?=.*[A-Za-z])[A-Za-z0-9._!#$+@\\-]{3,32}'}/>
        </label>
        {!email && <small>3–32 characters with at least one letter. Numbers and . _ ! # $ + @ - are welcome.</small>}
        <label>Password
          <span className="identity-password">
            <input type={show?'text':'password'} name="password" required minLength={email?1:8} maxLength={128}
              autoComplete={signup?'new-password':'current-password'} placeholder="At least 8 characters"/>
            <button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>
              {show?<EyeOff size={19}/>:<Eye size={19}/>}
            </button>
          </span>
        </label>
        {signup && <small>Keep your login details safe. Username accounts have no email recovery.</small>}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="identity-primary">{busy?'Please wait…':signup?'Create account':'Sign in'} <ArrowRight size={17}/></button>
      </form>
      <button disabled={busy} onClick={()=>switchMode(signup?'signin':'signup')}>{signup?'Already registered? Sign in':'Create a Luminous ID'}</button>
      {!local && !signup && <button disabled={busy} onClick={()=>switchMode(email?'signin':'email')}>{email?'Use a username':'Use an existing email account'}</button>}
    </section>
  </main>;
}
