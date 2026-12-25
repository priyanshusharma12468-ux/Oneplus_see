const version=1;
const key=user=>'luminous.guide.'+(user?.id||'guest');
const flags=['offered','started','completed','skipped'];
const valid=id=>typeof id==='string'&&/^[a-z-]{1,32}$/.test(id);
export function clean(raw){
  const state={version};
  for(const flag of flags)state[flag]=raw?.[flag]===true;
  for(const name of ['last','paused','course'])state[name]=valid(raw?.[name])?raw[name]:null;
  for(const name of ['done','hints'])state[name]=Array.isArray(raw?.[name])?[...new Set(raw[name].filter(valid))].slice(0,40):[];
  return state;
}
const memory=new Map();
export function read(user){
  try{return clean(JSON.parse(localStorage.getItem(key(user)))||memory.get(key(user)))}catch{return clean(memory.get(key(user)))}
}
function store(user,value){
  memory.set(key(user),value);
  try{localStorage.setItem(key(user),JSON.stringify(value))}catch{/* session fallback */}
}
let queue=Promise.resolve();
export function save(user,patch){
  const state=clean({...read(user),...patch});
  store(user,state);
  if(user&&!user.isLocal)queue=queue.then(async()=>{
    const {supabase}=await import('../services/supabaseClient.js');
    if(!supabase)return;
    const {error}=await supabase.from('luminous_tours').upsert({owner_id:user.id,progress:state});
    if(error)throw error;
  }).catch(()=>window.dispatchEvent(new Event('guide-local-only')));
  return state;
}
export async function hydrate(user){
  if(!user||user.isLocal)return;
  const before=read(user);
  await queue;
  const {supabase}=await import('../services/supabaseClient.js');
  const result=await supabase?.from('luminous_tours').select('progress').eq('owner_id',user.id).maybeSingle();
  if(result?.error)throw result.error;
  if(result?.data&&JSON.stringify(before)===JSON.stringify(read(user))){
    const remote=clean(result.data.progress);
    store(user,remote);
  }
}
export function first(user,state,now=Date.now()){
  if(state.offered||state.started||state.completed||state.skipped)return false;
  if(!user)return true;
  return Math.abs(now-Date.parse(user.created_at))<900000;
}
