import {z} from 'zod';
import {createUserScopedClient} from '../config/supabase.js';
import {ApiError} from '../utils/apiError.js';
const bookmark=z.object({question:z.string().max(6000),answer:z.string().max(20000),time:z.number().finite()});
const library=z.object({
  videos:z.array(z.string().regex(/^[a-zA-Z0-9_-]{11}$/)).max(40),
  solutions:z.array(bookmark).max(20),
  videoLanguage:z.string().regex(/^[a-z]{2}$|^hinglish$/).optional(),
  difficulty:z.enum(['Easy','Moderate','Challenging']).optional(),
  format:z.enum(['More detail','Shorter','Step by step']).optional(),
}).strict();
export const libraryInput=z.discriminatedUnion('action',[
  z.object({action:z.literal('save'),library}).strict(),
  z.object({action:z.literal('load')}).strict(),z.object({action:z.literal('delete')}).strict(),
]);
export async function libraryController(req,res,next){
  if(!req.accessToken)return next(new ApiError(403,'ACCOUNT_REQUIRED','Sign in with Supabase first.'));
  try{
    const table=createUserScopedClient(req.accessToken).from('learning_library');
    const {action}=req.body;
    const {data,error}=await (action==='save'?table.upsert({owner_id:req.user.id,library:req.body.library}):
      action==='delete'?table.delete().eq('owner_id',req.user.id):table.select('library').eq('owner_id',req.user.id).maybeSingle());
    if(error)throw error;
    res.json({library:data?.library?library.parse(data.library):null});
  }catch{next(new ApiError(503,'LIBRARY_UNAVAILABLE','Learning backup unavailable. Check the learning library migration.'));}
}
