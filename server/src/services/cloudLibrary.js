import {getSupabaseAdmin} from '../config/supabase.js';
import {ApiError} from '../utils/apiError.js';

export const durable=req=>!!req.accessToken&&process.env.LUMINOUS_LIBRARY_DB==='true';
const table=()=>getSupabaseAdmin().from('luminous_library');
function checked({error,data}){
  if(error)throw new ApiError(error.code==='P0001'||error.code==='23505'?409:503,'LIBRARY_WRITE','Library unavailable or changed. Refresh and try again.');
  return data;
}
export function metadata(row){
 return {revision:row.revision,flags:row.flags,expiresAt:row.expires_at?Date.parse(row.expires_at):null};
}
export async function write(req,kind,id,op,body,expected=0,parent=null){
 const response=await getSupabaseAdmin().rpc('luminous_write',{who:req.user.id,k:kind,item:id,op,expected,body,parent});
 return metadata(checked(response));
}
export async function read(req,kind,id,lease=false){
 const q=lease?table().update({busy_until:new Date(Date.now()+180000).toISOString()}).select():table().select();
 const row=checked(await q.eq('owner_id',req.user.id).eq('kind',kind).eq('id',id).is('deleted_at',null).maybeSingle());
 return row?{...row.payload,...metadata(row)}:null;
}
export async function list(req,kind,offset=0,limit=30){
 const fields=kind==='chat'?'id,revision,flags,expires_at,payload->conversation':'id,revision,flags,expires_at,payload';
 const result=await table().select(fields,{count:'exact'}).eq('owner_id',req.user.id).eq('kind',kind)
   .is('deleted_at',null).order('created_at',{ascending:false}).order('id').range(offset,offset+limit-1);
 return {rows:checked(result).map(r=>({...r.payload,...r.conversation,...metadata(r)})),total:result.count};
}
export async function removed(req){
 const ids=[];
 for(let start=0;;start+=500){
   const rows=checked(await table().select('id').eq('owner_id',req.user.id).eq('kind','scan').not('deleted_at','is',null).order('id').range(start,start+499));
   ids.push(...rows.map(x=>x.id));if(rows.length<500)return ids;
 }
}
