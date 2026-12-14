import {createHash,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {config} from '../config/env.js';
import {getSupabaseAdmin} from '../config/supabase.js';
import {ApiError} from '../utils/apiError.js';

const username=process.env.KAGGLE_USERNAME;
const token=process.env.KAGGLE_API_TOKEN;
export const kaggleEnabled=Boolean(config.isSupabaseConfigured && token && /^[a-z0-9_-]+$/i.test(username||''));
const bucket=()=>getSupabaseAdmin().storage.from('luminous-gpu');
const slug=id=>'luminous-'+createHash('sha256').update(id).digest('hex').slice(0,24);
const failed=()=>new ApiError(422,'GPU_FAILED','Kaggle could not finish this scan.');
function unwrap({data,error}){
  if(error || !data)throw new ApiError(503,'GPU_STORAGE','Private scan storage unavailable.');
  return data;
}
export async function kaggleCall(method,body){
  const response=await fetch('https://api.kaggle.com/v1/kernels.KernelsApiService/'+method,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  if(response.status===401 || response.status===403)throw new ApiError(503,'GPU_AUTH','Kaggle access denied.');
  if(!response.ok && method!=='SaveKernel')throw new Error('Kaggle status unavailable');
  const result=await response.json().catch(()=>null);
  if(!response.ok || !result || result.error){
    const reason=JSON.stringify(result?.error||'');
    if(/quota|weekly limit|accelerator hours/i.test(reason))throw new ApiError(503,'GPU_QUOTA','Kaggle GPU quota reached.');
    if(response.status===429 || response.status>=500 || /concurrent|too many|busy|temporar|running|capacity|limit|queue/i.test(reason)){
      throw new ApiError(503,'GPU_CAPACITY','Kaggle is at capacity.');
    }
    throw new ApiError(503,'GPU_REJECTED','Kaggle rejected this request.');
  }
  return result;
}

// Never attach account credentials or inline user photos in notebook history.
export async function makeNotebook(input,output){
  const doc=JSON.parse(await readFile(new URL('../../../public/partcrafter.ipynb',import.meta.url),'utf8'));
  const cells=doc.cells.filter(c=>c.cell_type==='code');
  const first=cells[0].source.join('');
  const last=cells.at(-1).source.join('');
  if(!first.includes("inputs=Path('/kaggle/input')") || !last.includes('output=work/'))throw failed();
  cells[0].source=first.replace("inputs=Path('/kaggle/input')",`import requests
inputs=root/'incoming'
inputs.mkdir()
response=requests.get(${JSON.stringify(input)},timeout=60)
assert response.status_code==200, 'Scan expired'
(inputs/'views.jpg').write_bytes(response.content)
del response`);
  cells.at(-1).source=last.replace('output=work/','output=root/')+`
assert multi and not demo and output.stat().st_size<=4000000
response=requests.put(${JSON.stringify(output)},data=output.read_bytes(),headers={'Content-Type':'model/gltf-binary'},timeout=90)
assert response.ok, 'Model delivery failed'
print('Model delivered')
`;
  return JSON.stringify({...doc,cells});
}

function validateGrid(grid){
  // Browser canvases emit baseline or progressive JPEG. Skip variable-length metadata.
  for(let i=2;i+9<grid.length && grid[i]===0xff;){
    const type=grid[i+1],length=grid.readUInt16BE(i+2);
    if(length<2 || i+length+2>grid.length || type===0xda)break;
    if(type===0xc0 || type===0xc2){
      if(length>=8 && grid.readUInt16BE(i+5)===1920 && grid.readUInt16BE(i+7)===1920)return;
      break;
    }
    i+=2+length;
  }
  throw new ApiError(400,'INVALID_GRID','Expected a 1920 × 1920 nine-view JPEG.');
}

// A job identifier from a URL alone cannot open a different user's scan.
const storageId=(job,owner)=>owner?createHash('sha256').update(owner+':'+job).digest('hex').slice(0,32):job;
export async function submitScan(grid,owner){
  validateGrid(grid);
  const storage=bucket();
  const job=randomBytes(16).toString('hex');
  const id=storageId(job,owner);
  // Atomic quota guard across serverless replicas. Sweep abandoned transfers.
  const interval=600000;
  const slotIndex=Math.floor(Date.now()/interval);
  const slot='slot-'+slotIndex+'.json';
  const stale=unwrap(await storage.list('',{limit:100,sortBy:{column:'created_at',order:'asc'}}))
    .filter(f=>Date.parse(f.created_at)<Date.now()-7200000 && /^(slot-\d+\.json|[a-f0-9]{32}\.(jpg|glb))$/.test(f.name));
  if(stale.length)await storage.remove(stale.map(f=>f.name));
  const lock=await storage.upload(slot,'{}',{contentType:'application/json',upsert:false});
  if(lock.error){
    if(String(lock.error.statusCode)==='409' || lock.error.error==='Duplicate'){
      throw new ApiError(429,'GPU_SLOT','GPU slot busy.',{retryAt:(slotIndex+1)*interval+2000});
    }
    throw new ApiError(503,'GPU_STORAGE','Private scan storage unavailable.');
  }
  const photo=id+'.jpg';
  try{
    unwrap(await storage.upload(photo,grid,{contentType:'image/jpeg'}));
    const input=unwrap(await storage.createSignedUrl(photo,3600));
    const output=unwrap(await storage.createSignedUploadUrl(id+'.glb'));
    const text=await makeNotebook(input.signedUrl,output.signedUrl);
    const result=await kaggleCall('SaveKernel',{
      slug:username+'/'+slug(id),newTitle:slug(id),text,language:'python',kernelType:'notebook',
      isPrivate:true,enableGpu:true,enableInternet:true,machineShape:'NvidiaTeslaT4',sessionTimeoutSeconds:3600
    }).catch(async error=>{
      // A lost response can still mean the private notebook was accepted.
      if(error instanceof ApiError)throw error;
      const existing=await kaggleCall('GetKernel',{userName:username,kernelSlug:slug(id)}).catch(()=>null);
      if(existing?.metadata?.isPrivate && existing.metadata.ref===username+'/'+slug(id))return existing.metadata;
      throw error;
    });
    if(!result.ref && !result.url && !result.kernelId)throw failed();
    return job;
  }catch(error){
    await storage.remove([photo,slot]);
    throw error;
  }
}

export async function pollScan(job,owner){
  const id=storageId(job,owner);
  const storage=bucket();
  const files=unwrap(await storage.list('',{search:id}));
  const photo=id+'.jpg', model=id+'.glb';
  if(files.some(f=>f.name===model)){
    const file=unwrap(await storage.download(model));
    const glb=Buffer.from(await file.arrayBuffer());
    if(glb.length<20 || glb.length>4000000 || glb.toString('ascii',0,4)!=='glTF' ||
       glb.readUInt32LE(4)!==2 || glb.readUInt32LE(8)!==glb.length)throw failed();
    if(files.some(f=>f.name===photo))await storage.remove([photo]);
    return glb;
  }
  const input=files.find(f=>f.name===photo);
  if(!input || Date.parse(input.created_at)<Date.now()-6600000)throw failed();
  const {status}=await kaggleCall('GetKernelSessionStatus',{userName:username,kernelSlug:slug(id)});
  if([3,4,5,'ERROR','CANCEL_REQUESTED','CANCEL_ACKNOWLEDGED'].includes(status)){
    await storage.remove([photo]);
    throw failed();
  }
  return [1,2,'RUNNING','COMPLETE'].includes(status)?'running':'queued';
}
