import {createHash} from 'node:crypto';
import {memoryStore} from '../services/memoryStore.service.js';
import * as cloud from '../services/cloudLibrary.js';
import {sweep} from '../services/retention.js';
import {ApiError} from '../utils/apiError.js';

// Transfer only records owned by this tab's previous guest capability.
// Stable item IDs and create-only writes make repeated verification safe.
const transferring=new Set();
export async function transfer(req,res,next){
  const key=req.headers['x-luminous-guest'];
  if(!req.accessToken||req.user.is_anonymous||!(/^[a-f0-9]{64}$/).test(key))return next(new ApiError(401,'SIGN_IN','Sign in first.'));
  const owner='guest:'+createHash('sha256').update(key).digest('hex');
  if(transferring.has(owner))return next(new ApiError(409,'BUSY','Transfer already in progress.'));
  transferring.add(owner);
  try{
    sweep();
    const id=req.user.id;
    const hosted=cloud.durable(req);
    const save=async(kind,row,payload,parent)=>{
      try{await cloud.write(req,kind,row.id,'create',payload,0,parent)}
      catch(err){if(err.statusCode!==409||!await cloud.read(req,kind,row.id))throw err}
    };
    for(const scan of memoryStore.scans.values()){
      if(scan.userId!==owner)continue;
      if(hosted){
        const payload={...scan,userId:id};
        delete payload.rawBuffer;
        await save('scan',scan,payload);
        memoryStore.scans.delete(scan.id);
      }else scan.userId=id;
    }
    for(const row of memoryStore.conversations.values()){
      if(row.user_id!==owner)continue;
      const messages=(memoryStore.messages.get(row.id)||[]).map(m=>({...m,user_id:id}));
      if(!messages.length)continue;
      if(hosted){
        const parent=row.scan_id&&await cloud.read(req,'scan',row.scan_id)?row.scan_id:null;
        await save('chat',row,{conversation:{...row,user_id:id,scan_id:parent},messages},parent);
        memoryStore.messages.delete(row.id);
        memoryStore.conversations.delete(row.id);
      }else{
        row.user_id=id;
        memoryStore.messages.set(row.id,messages);
      }
    }
    res.json({success:true});
  }catch(err){next(err)}
  finally{transferring.delete(owner)}
}
