

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();

function isPlaceholder(value) {
  if (!value) return true;
  return (
    value.includes('your-project-ref') ||
    value.includes('your-supabase-anon-key') ||
    value.includes('example.supabase.co')
  );
}

export const isSupabaseClientConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !isPlaceholder(supabaseUrl) &&
    !isPlaceholder(supabaseAnonKey)
);

export let supabase=null;
const android=globalThis.Capacitor?.getPlatform?.()==='android';
let pending;
export function needsCloudSession(){
  if(!isSupabaseClientConfigured)return false;
  if(android)return true;
  try{
    const ref=new URL(supabaseUrl).hostname.split('.')[0];
    return Boolean(localStorage.getItem('sb-'+ref+'-auth-token') || /[?#&](access_token|code|error_description)=/.test(location.href));
  }catch{return true;}
}
export function loadClient(){
  if(!isSupabaseClientConfigured)return Promise.resolve(null);
  if(!pending)pending=import('@supabase/supabase-js').then(async ({createClient})=>{
    supabase=createClient(supabaseUrl,supabaseAnonKey,{auth:{
      persistSession:true,autoRefreshToken:true,detectSessionInUrl:!android,
      ...(android?{storage:(await import('../android.js')).storage}:{})
    }});
    return supabase;
  }).catch(error=>{pending=null;throw error;});
  return pending;
}
