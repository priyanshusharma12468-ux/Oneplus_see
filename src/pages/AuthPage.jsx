import {ensureLogin,takeLogin} from '../services/guestAccess.js';
import {resumeGuest} from '../services/resumeGuest.js';
import {useEffect,useRef,useState} from 'react';
import {Link,Navigate,useSearchParams} from 'react-router-dom';
import {ArrowRight,Mail,Check,ArrowLeft} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {isSupabaseClientConfigured} from '../services/supabaseClient.js';
import {address,masked,challenge,destination,message} from '../services/emailOtp.js';
import {LuminousMark} from '../components/LuminousMark.jsx';
import '../styles/account.css';
import '../styles/otp.css';

const sitekey=import.meta.env.VITE_TURNSTILE_SITE_KEY;
const enabled=isSupabaseClientConfigured&&import.meta.env.VITE_EMAIL_OTP_READY==='true';

function SecurityCheck({onToken}){
  const host=useRef(null);
  useEffect(()=>{
    const script=document.createElement('script');
    let id;
    const reset=()=>onToken('');
    const render=()=>{if(host.current)id=window.turnstile.render(host.current,{
      sitekey,callback:onToken,'expired-callback':reset,'error-callback':reset,size:'flexible'
    })};
    if(window.turnstile)render();
    else{
      script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload=render;
      document.head.append(script);
    }
    return ()=>{script.onload=null;script.remove();if(id!=null)window.turnstile?.remove(id)};
  },[onToken]);
  return <div ref={host} aria-label="Security check"/>;
}

function CodeBoxes({code,update,disabled}){
  const inputs=useRef([]);
  useEffect(()=>{inputs.current[0]?.focus()},[]);
  const focus=i=>{const el=inputs.current[i];el?.focus();el?.select()};
  function enter(i,value){
    const digits=value.replace(/\D/g,'').slice(0,6);
    if(!digits)return;
    const start=digits.length===6?0:i;
    const next=code.slice();
    [...digits].forEach((digit,n)=>{if(start+n<6)next[start+n]=digit});
    update(next);
    focus(Math.min(5,start+digits.length));
  }
  return <fieldset className="otp-boxes" disabled={disabled}>
    <legend>Six-digit code</legend>
    {code.map((v,i)=><input key={i} ref={el=>{inputs.current[i]=el}} aria-label={'Digit '+(i+1)+' of 6'}
      type="text" required inputMode="numeric" autoComplete={i===0?'one-time-code':'off'}
      value={v} maxLength={6} pattern="[0-9]" onFocus={e=>e.target.select()}
      onPaste={e=>{e.preventDefault();enter(i,e.clipboardData.getData('text'))}}
      onChange={e=>{
        if(e.target.value)enter(i,e.target.value);
        else update(code.map((d,n)=>i===n?'':d));
      }}
      onKeyDown={e=>{
        if(e.key==='Backspace'){
          e.preventDefault();
          const at=v?i:Math.max(0,i-1);
          update(code.map((d,n)=>n===at?'':d));focus(at);
        }
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
          e.preventDefault();focus(i+(e.key==='ArrowLeft'?-1:1));
        }
      }}/>)}
  </fieldset>;
}

function SignedIn({next}){
  const [done,setDone]=useState(null);
  const work=useRef(null);
  useEffect(()=>{
    let active=true;
    work.current??=resumeGuest(next);
    work.current.then(result=>{if(active)setDone(result)});
    return ()=>{active=false};
  },[next]);
  if(done?.error)return <main className="identity-screen"><section><p role="alert">{done.error}</p><Link to={next}>Continue</Link></section></main>;
  return done?<Navigate replace to={done.next} state={done.state}/>:<main className="identity-screen"><div className="otp-success" role="status"><Check/> Signed in</div></main>;
}

const blank=()=>Array(6).fill('');
export default function AuthPage(){
  const {user,authenticate}=useAuth();
  const [params]=useSearchParams();
  const [pending,setPending]=useState(()=>enabled?challenge():null);
  const [email,setEmail]=useState(pending?.email||'');
  const [code,setCode]=useState(blank);
  const [mode,setMode]=useState('otp');
  const [now,setNow]=useState(Date.now);
  const [busy,setBusy]=useState('');
  const lock=useRef(false);
  const [error,fail]=useState('');
  const [captcha,setCaptcha]=useState('');
  const [attempt,restart]=useState(0);
  const seconds=pending?Math.max(0,Math.ceil((pending.sent+60000-now)/1000)):0;
  const otp=mode==='otp';
  const local=mode==='local';
  useEffect(()=>{
    if(!pending)return;
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[pending]);
  if(user)return <SignedIn next={user.isLocal?'/profile':destination(params.get('next'))}/>;
  const expired=pending&&now>=pending.sent+300000;
  function change(next){
    setMode(next);fail('');setCode(blank());setPending(null);challenge(null);setCaptcha('');restart(n=>n+1);
  }
  async function submit(e){
    e.preventDefault();
    if(lock.current)return;
    const resend=e.nativeEvent.submitter?.value==='resend';
    const verify=otp&&pending&&!resend;
    if(otp&&(!enabled||(sitekey&&!captcha)))return;
    if(resend&&seconds)return;
    const target=pending?.email||address(email);
    if(otp&&!target)return fail('Enter a valid email address.');
    if(verify&&(expired||code.join('').length!==6))return fail('Enter a current six-digit code.');
    const values=new FormData(e.currentTarget);
    if(verify||(!otp&&!local))ensureLogin();
    lock.current=true;setBusy(verify?'Verifying':otp?'Sending':'Signing in');fail('');
    try{
      if(!otp){
        await authenticate(mode==='email'?'email':'signin',Object.fromEntries(values),local);
      }else{
        await authenticate('otp',{email:target,token:verify?code.join(''):undefined,captchaToken:captcha||undefined});
        if(!verify){
          const entry={email:target,sent:Date.now()};
          challenge(entry);setPending(entry);setNow(entry.sent);setCode(blank());
        }
      }
    }catch(err){
      fail(otp?message(err,verify):'Unable to sign in. Check your details and connection.');
      if(verify)setCode(blank());
    }finally{
      if(otp){setCaptcha('');restart(n=>n+1)}
      lock.current=false;setBusy('');
    }
  }
  return <main className="identity-screen otp-screen">
    <section className="identity-panel account-glass">
      <Link to="/profile" onClick={takeLogin}><ArrowLeft size={17}/> Profile</Link>
      <div className="identity-mark"><LuminousMark size={34} lightweight/> Luminous</div>
      <form key={mode+(pending?.sent||'')} onSubmit={submit} aria-busy={!!busy}>
        <h1>{pending?'Check your email':otp?(params.get('intent')==='create'?'Create your free account':'Sign in to Luminous'):'Existing account'}</h1>
        <p role="status">{pending?'Enter the code sent to '+masked(pending.email)+'. It expires in five minutes.':otp?'Sign in or create an account with your email.':local?'Use the username saved in this browser.':mode==='email'?'Use your existing email and password.':'Use your original online username.'}</p>
        {pending?<CodeBoxes key={attempt} code={code} update={setCode} disabled={!!busy}/>:otp?
          <label>Email address<span className="otp-mail"><Mail size={19}/><input required autoComplete="email" type="email" maxLength={254} value={email} disabled={!!busy} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></span></label>:
          <><label>{mode==='email'?'Email':'Username'}<input type={mode==='email'?'email':'text'} name={mode==='email'?'email':'username'} autoComplete="username" required maxLength={mode==='email'?254:32}/></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128}/></label></>}
        {otp&&!enabled&&<p role="status">Email sign-in is awaiting delivery setup. You can still use your existing ID or continue as a guest.</p>}
        {otp&&enabled&&sitekey&&<SecurityCheck key={attempt} onToken={setCaptcha}/>}
        {(error||expired)&&<p role="alert">{error||'This code has expired. Request a new one.'}</p>}
        <button className="identity-primary" disabled={!!busy||(otp&&(!enabled||(sitekey&&!captcha)||expired))}>
          {busy||(!otp?'Sign in':pending?'Verify and Continue':'Continue with Email')} <ArrowRight size={18}/>
        </button>
        {pending&&<div className="otp-row">
          <button type="button" disabled={!!busy} onClick={()=>change('otp')}>Change Email</button>
          <button type="submit" value="resend" formNoValidate disabled={!!busy||seconds>0||!!(sitekey&&!captcha)}>{seconds?'Resend in '+seconds+'s':'Resend OTP'}</button>
        </div>}
      </form>
      {!pending&&<div className="otp-row">
        {otp?<><button disabled={!!busy} onClick={()=>change('legacy')}>Existing online ID</button><button disabled={!!busy} onClick={()=>change('local')}>Local ID</button>{!enabled&&<button disabled={!!busy} onClick={()=>change('email')}>Existing email and password</button>}</>:<button disabled={!!busy} onClick={()=>change('otp')}>Use email instead</button>}
        <Link to="/home" onClick={takeLogin}>Continue as guest</Link>
      </div>}
      <footer><Link to="/terms">Terms of Service</Link><Link to="/privacy">Privacy Policy</Link></footer>
    </section>
  </main>;
}
