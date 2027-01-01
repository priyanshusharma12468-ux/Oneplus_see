const key='luminous.email.challenge';
export function address(value){
  const email=String(value||'').trim().toLowerCase();
  const [name]=email.split('@');
  if(email.length>254||!name||name.length>64||name.startsWith('.')||name.endsWith('.')||
     email.includes('..')||email.endsWith('.invalid')||
     !/^[^\s@<>]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email))return '';
  return email;
}
export function masked(email){
  const [name,domain]=email.split('@');
  return name[0]+'***@'+domain;
}
export function destination(next){
  if(next==='/control')return next;
  return /^\/(?:home|history|library|settings|profile|scan|tools|shopping|compare|chat|results)(?:\/[\w-]+)?$/.test(next)?next:'/home';
}
export function challenge(value){
  try{
    if(value===null)sessionStorage.removeItem(key);
    else if(value)sessionStorage.setItem(key,JSON.stringify({email:value.email,sent:value.sent}));
    const saved=JSON.parse(sessionStorage.getItem(key));
    if(saved&&address(saved.email)&&Number.isFinite(saved.sent)&&Date.now()-saved.sent>=0&&Date.now()-saved.sent<300000)return saved;
    sessionStorage.removeItem(key);
  }catch{/* Continue in memory when session storage is unavailable. */}
  return null;
}
export function message(error,verify){
  if(error.status===429||error.code==='over_email_send_rate_limit')return 'Too many requests. Please wait before trying again.';
  if(error.code==='captcha_failed')return 'Please complete the security check again.';
  if(error.name==='AuthRetryableFetchError'||error.name==='TypeError'||error.status===0)return 'Check your connection and try again.';
  if(error.status>=500||error.code==='unexpected_failure')return 'Sign-in is temporarily unavailable. Please try again later.';
  return verify?'This code is incorrect, expired or already used. Try the latest code or request another.':'We could not send a code. Check the address or try later.';
}
export async function emailOtp(auth,{email,token,captchaToken}){
  email=address(email);
  if(!email)throw Error('Invalid address');
  if(token!==undefined){
    if(!/^\d{6}$/.test(token))throw Error('Invalid code');
    const {data,error}=await auth.verifyOtp({email,token,type:'email',options:{captchaToken}});
    if(error)throw error;
    if(!data?.session?.access_token||!data.user?.id)throw Error('Verification incomplete');
    challenge(null);
    return;
  }
  const {error}=await auth.signInWithOtp({email,options:{shouldCreateUser:true,captchaToken}});
  if(error)throw error;
}
