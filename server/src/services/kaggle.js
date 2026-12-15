import {createHash, randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {config} from '../config/env.js';
import {getSupabaseAdmin} from '../config/supabase.js';
import {ApiError} from '../utils/apiError.js';

const username=process.env.KAGGLE_USERNAME;
const token=process.env.KAGGLE_API_TOKEN;
export const kaggleEnabled=Boolean(config.isSupabaseConfigured && token && /^[a-z0-9_-]+$/i.test(username||''));
const bucket=()=>getSupabaseAdmin().storage.from('luminous-gpu');
const slug=id=>'luminous-'+createHash('sha256').update(id).digest('hex').slice(0,24);
const dataset=id=>slug(id)+'-views';
const maxBytes=4000000;
const lifetime=24*60*60*1000;
const failed=()=>new ApiError(422,'GPU_FAILED','Kaggle could not finish this scan.');
const storageError=()=>new ApiError(503,'GPU_STORAGE','Private scan storage unavailable.');
function unwrap({data,error}){
  if(error || !data)throw storageError();
  return data;
}

async function request(method,body){
  const service=method==='StartBlobUpload'?'blobs.BlobApiService':
    method.includes('Dataset')?'datasets.DatasetApiService':'kernels.KernelsApiService';
  const response=await fetch('https://api.kaggle.com/v1/'+service+'/'+method,{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(12000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  if(response.status===401 || response.status===403)throw new ApiError(503,'GPU_AUTH','Kaggle access denied.');
  return response;
}

export async function kaggleCall(method,body){
  const response=await request(method,body);
  const result=await response.json().catch(()=>null);
  if(response.status===404 && method.startsWith('Delete'))return {};
  if(!response.ok || !result || result.error || result.errorMessage){
    const reason=JSON.stringify(result?.error||result?.errorMessage||'');
    if(/quota|weekly limit|accelerator hours/i.test(reason))throw new ApiError(503,'GPU_QUOTA','Kaggle GPU quota reached.');
    if(response.status===429 || response.status>=500 || /concurrent|too many|busy|temporar|running|capacity|limit|queue/i.test(reason)){
      throw new ApiError(503,'GPU_CAPACITY','Kaggle is at capacity.');
    }
    throw new ApiError(503,'GPU_REJECTED','Kaggle rejected this request.');
  }
  return result;
}

// The notebook reads only its private attachment and writes a normal Kaggle output.
// Never put account credentials, signed links or image bytes in notebook history.
export async function makeNotebook(){
  const doc=JSON.parse(await readFile(new URL('../../../public/partcrafter.ipynb',import.meta.url),'utf8'));
  const cells=doc.cells.filter(c=>c.cell_type==='code');
  const first=cells[0].source.join('');
  if(!first.includes("inputs=Path('/kaggle/input')") || !first.includes('if demo:'))throw failed();
  cells[0].source=first.replace('if demo:',"if not multi or demo: raise ValueError('Missing private views.jpg')\nif demo:");
  cells.at(-1).source.push("\nassert output.name=='Luminous.glb' and output.stat().st_size<=4000000\n");
  return JSON.stringify({...doc,cells});
}

function safeUrl(raw,domain){
  const url=new URL(raw);
  if(url.protocol!=='https:' || !url.hostname.endsWith('.'+domain) || url.username || url.password || url.port)throw failed();
  return url;
}

async function uploadGrid(id,grid){
  const {createUrl,token:uploadToken}=await kaggleCall('StartBlobUpload',{
    type:'DATASET',name:'views.jpg',contentType:'image/jpeg',contentLength:grid.length,
    lastModifiedEpochSeconds:Math.floor(Date.now()/1000)
  });
  if(!uploadToken || !createUrl)throw storageError();
  const upload=await fetch(safeUrl(createUrl,'googleapis.com'),{
    method:'PUT',body:grid,redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'image/jpeg','Content-Range':'bytes 0-'+(grid.length-1)+'/'+grid.length}
  });
  if(!upload.ok)throw storageError();
  const name=dataset(id);
  const created=await kaggleCall('CreateDataset',{
    ownerSlug:username,slug:name,title:name,licenseName:'other',isPrivate:true,files:[{token:uploadToken}]
  });
  if(created.status?.toLowerCase()!=='ok')throw storageError();
}

async function launch(id){
  const kernelSlug=slug(id),ref=username+'/'+kernelSlug;
  const dataSource=username+'/'+dataset(id);
  const data={ownerSlug:username,datasetSlug:dataset(id)};
  const info=await kaggleCall('GetDataset',data);
  if(!info.isPrivate || info.ref!==dataSource)throw storageError();
  const text=await makeNotebook();
  const result=await kaggleCall('SaveKernel',{
    slug:ref,newTitle:kernelSlug,text,language:'python',kernelType:'notebook',
    datasetDataSources:[dataSource],isPrivate:true,enableGpu:true,enableInternet:true,
    machineShape:'NvidiaTeslaT4',sessionTimeoutSeconds:3600
  }).catch(async error=>{
    if(error instanceof ApiError)throw error;
    const existing=await kaggleCall('GetKernel',{userName:username,kernelSlug}).catch(()=>null);
    if(existing?.metadata?.isPrivate && existing.metadata.ref===ref &&
       existing.metadata.datasetDataSources?.includes(dataSource))return existing.metadata;
    throw error;
  });
  if((!result.kernelId && result.ref!==ref) || result.invalidDatasetSources?.length)throw storageError();
}

function checkModel(glb){
  if(glb.length<20 || glb.length>maxBytes || glb.toString('ascii',0,4)!=='glTF' ||
     glb.readUInt32LE(4)!==2 || glb.readUInt32LE(8)!==glb.length)throw failed();
  return glb;
}

async function downloadModel(id){
  let response=await request('DownloadKernelOutput',{ownerSlug:username,kernelSlug:slug(id),filePath:'Luminous.glb'});
  // Follow the scoped file redirect without forwarding Kaggle authorization.
  if([302,303,307].includes(response.status)){
    response=await fetch(safeUrl(response.headers.get('location'),'kaggleusercontent.com'),{
      redirect:'error',signal:AbortSignal.timeout(15000)
    });
  }
  if(!response.ok)throw new ApiError(503,'GPU_OUTPUT','Waiting for Kaggle to publish the model.');
  if(Number(response.headers.get('content-length'))>maxBytes)throw failed();
  const chunks=[];
  let size=0;
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>maxBytes)throw failed();
    chunks.push(chunk);
  }
  return checkModel(Buffer.concat(chunks));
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
  const interval=600000;
  const slotIndex=Math.floor(Date.now()/interval);
  const slot='slot-'+slotIndex+'.json';
  const marker=id+'.json';
  const files=unwrap(await storage.list('',{limit:200,sortBy:{column:'created_at',order:'asc'}}));
  const stale=files.filter(f=>Date.parse(f.created_at)<Date.now()-lifetime &&
    /^(slot-\d+\.json|[a-f0-9]{32}\.(jpg|glb|json))$/.test(f.name));
  if(stale.length)await storage.remove(stale.filter(f=>!isMarker(f.name)).map(f=>f.name));
  const lock=await storage.upload(slot,'{}',{contentType:'application/json',upsert:false});
  if(lock.error){
    if(String(lock.error.statusCode)==='409' || lock.error.error==='Duplicate'){
      throw new ApiError(429,'GPU_SLOT','GPU slot busy.',{retryAt:(slotIndex+1)*interval+2000});
    }
    throw storageError();
  }
  try{
    await Promise.all(stale.filter(f=>isMarker(f.name)).slice(0,3).map(f=>cleanup(storage,f.name.slice(0,32))));
    unwrap(await storage.upload(marker,'{}',{contentType:'application/json'}));
    await uploadGrid(id,grid);
    // Wait for indexing before asking Kaggle to bind the new private dataset.
    for(let attempt=0;attempt<6;attempt++){
      const {status}=await kaggleCall('GetDatasetStatus',{ownerSlug:username,datasetSlug:dataset(id)});
      if(status==='READY' || status===5){
        await launch(id);
        return job;
      }
      if(['FAILED','DELETED',6,7].includes(status))break;
      await sleep(1500);
    }
    throw storageError();
  }catch(error){
    await Promise.all([cleanup(storage,id),storage.remove([slot])]);
    throw error;
  }
}

const isMarker=name=>/^[a-f0-9]{32}\.json$/.test(name);
async function cleanup(storage,id){
  // Only remove the per-job temporary input. Retain its marker if cleanup needs a retry.
  try{
    await kaggleCall('DeleteDataset',{ownerSlug:username,datasetSlug:dataset(id)});
    await storage.remove([id+'.json']);
  }catch{/* The next sweep can retry without losing a completed model. */}
}

export async function pollScan(job,owner){
  const id=storageId(job,owner);
  const storage=bucket();
  const files=unwrap(await storage.list('',{search:id}));
  const model=id+'.glb';
  const marker=files.find(f=>f.name===id+'.json');
  if(files.some(f=>f.name===model)){
    const file=unwrap(await storage.download(model));
    return checkModel(Buffer.from(await file.arrayBuffer()));
  }
  if(!marker){
    if(files.some(f=>f.name===id+'.jpg'))throw new ApiError(422,'GPU_LEGACY','This older scan used an expired link. Start a new scan.');
    throw failed();
  }
  if(Date.parse(marker.created_at)<Date.now()-lifetime){
    await cleanup(storage,id);
    throw new ApiError(422,'GPU_EXPIRED','This scan expired after 24 hours. Start a new scan.');
  }
  const {status}=await kaggleCall('GetKernelSessionStatus',{userName:username,kernelSlug:slug(id)});
  // The Kaggle protobuf API omits its zero-valued QUEUED enum from JSON.
  if(status===undefined || [0,'QUEUED'].includes(status))return 'queued';
  if([1,'RUNNING'].includes(status))return 'running';
  if([2,'COMPLETE'].includes(status)){
    const glb=await downloadModel(id);
    unwrap(await storage.upload(model,glb,{contentType:'model/gltf-binary',upsert:true}));
    await cleanup(storage,id);
    return glb;
  }
  if([3,4,5,'ERROR','CANCEL_REQUESTED','CANCEL_ACKNOWLEDGED'].includes(status)){
    await cleanup(storage,id);
    if(status!==3 && status!=='ERROR')throw new ApiError(422,'GPU_CANCELLED','Kaggle cancelled the reconstruction.');
    throw new ApiError(422,'GPU_FAILED','Kaggle failed to reconstruct these views. Retry with clear, overlapping angles.');
  }
  throw new ApiError(503,'GPU_STATUS','Could not confirm the Kaggle run status.');
}
