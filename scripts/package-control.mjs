import {build} from 'vite';
import react from '@vitejs/plugin-react';
import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {config} from '../server/src/config/env.js';

const dir=resolve(process.argv[2]||'.');
const project=JSON.parse(readFileSync(join(dir,'.vercel/project.json')));
if(project.projectName!=='luminous-control-centre'||dir===process.cwd())throw Error('Use a separate linked admin folder');
if(!config.isSupabaseConfigured||config.SUPABASE_ANON_KEY===config.SUPABASE_SERVICE_ROLE_KEY||
   !config.SUPABASE_URL.startsWith('https://'))throw Error('Check Supabase configuration');
const key=config.SUPABASE_ANON_KEY;
if(!key.startsWith('sb_publishable_')&&JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='anon')throw Error('Expected public key');
await build({configFile:false,root:'admin',envDir:false,plugins:[react()],publicDir:false,
  define:{'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(config.SUPABASE_URL),
    'import.meta.env.VITE_SUPABASE_ANON_KEY':JSON.stringify(key)},
  build:{outDir:join(dir,'public'),emptyOutDir:false}});
function copy(src,dest=src){
  mkdirSync(dirname(join(dir,dest)),{recursive:true});
  copyFileSync(src,join(dir,dest));
}
copy('admin/api.js','api/index.js');
for(const file of ['config/env','config/supabase','middleware/auth.middleware','middleware/error.middleware',
  'utils/apiError','utils/apiResponse','utils/logger','routes/releases','routes/apk'])copy('server/src/'+file+'.js');
copy('server/package.json','package.json');
copy('server/package-lock.json','package-lock.json');
writeFileSync(join(dir,'vercel.json'),JSON.stringify({
  framework:null,buildCommand:'',outputDirectory:'public',installCommand:'npm ci --omit=dev',
  functions:{'api/index.js':{maxDuration:60}},
  rewrites:[{source:'/api/releases/:path*',destination:'/api/index'},{source:'/control',destination:'/index.html'}],
  headers:[{source:'/(.*)',headers:[
    {key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'no-referrer'},
    {key:'Content-Security-Policy',value:"default-src 'self'; connect-src 'self' "+new URL(config.SUPABASE_URL).origin+"; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"}
  ]}]
}));
