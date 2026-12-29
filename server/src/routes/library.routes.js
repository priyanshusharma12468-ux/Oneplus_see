import * as cloud from '../services/cloudLibrary.js';
import {z} from 'zod';
import {memoryStore} from '../services/memoryStore.service.js';
import {mark} from '../services/retention.js';
import {sendSuccess} from '../utils/apiResponse.js';
import { Router } from 'express';
import { libraryController } from '../controllers/library.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { savedIdParamSchema, saveItemSchema } from '../schemas/saved.schema.js';

const router = Router();

router.post('/saved', authMiddleware, validate(saveItemSchema), libraryController.saveItem);
router.get('/saved', authMiddleware, libraryController.listSaved);
router.delete('/saved/:id', authMiddleware, validate(savedIdParamSchema, 'params'), libraryController.deleteSaved);

const folderKey=z.string().max(400).regex(/^(scan|chat|tool|product|answer|research|translation|model):.+$/);
const folderSet=z.object({
  revision:z.number().int().nonnegative().nullable(),
  groups:z.array(z.object({
    id:z.string().uuid(), name:z.string().trim().min(1).max(48), description:z.string().max(160).optional(),
    tone:z.enum(['blue','green','purple','pink','gold']), icon:z.number().int().min(0).max(5),
    items:z.array(folderKey).max(1000), pin:z.boolean().optional(), cover:folderKey.nullish()
  }).strict()).max(100)
}).strict();
router.get('/library-folders',authMiddleware,async(req,res,next)=>{
  if(!cloud.durable(req))return sendSuccess(res,{enabled:false});
  try{
    const row=await cloud.read(req,'folders',req.user.id);
    return sendSuccess(res,{enabled:true,groups:row?.groups||[],revision:row?.revision??null});
  }catch(err){return next(err)}
});
router.put('/library-folders',authMiddleware,async(req,res,next)=>{
  if(!cloud.durable(req))return res.sendStatus(403);
  const parsed=folderSet.safeParse(req.body);
  if(!parsed.success)return res.sendStatus(400);
  const {groups,revision}=parsed.data;
  try{
    return sendSuccess(res,await cloud.write(req,'folders',req.user.id,revision===null?'create':'replace',{groups},revision??0));
  }catch(err){return next(err)}
});

const change=z.object({bucket:z.enum(['liked','saved','important','filed']),value:z.boolean(),revision:z.number().int().nonnegative()}).strict();
router.post('/library/:kind/:id',authMiddleware,async(req,res,next)=>{
  if(cloud.durable(req)){
    const input=change.safeParse(req.body);
    if(!input.success||!['scan','chat'].includes(req.params.kind)||!z.string().uuid().safeParse(req.params.id).success)return res.sendStatus(400);
    const {bucket,value,revision}=input.data;
    try{return sendSuccess(res,await cloud.write(req,req.params.kind,req.params.id,'flag',{[bucket]:value},revision))}catch(err){return next(err)}
  }
  const scan=req.params.kind==='scan';
  const row=scan?memoryStore.scans.get(req.params.id):req.params.kind==='chat'?memoryStore.conversations.get(req.params.id):null;
  if(!row||(scan?row.userId:row.user_id)!==req.user.id)return res.sendStatus(404);
  const parsed=change.safeParse(req.body);
  if(!parsed.success)return res.sendStatus(400);
  const {bucket,value,revision}=parsed.data;
  if(revision!==(row.revision||0))return res.status(409).json({error:{message:'Library changed. Refresh to see the latest version.'}});
  if(scan&&bucket==='saved'&&!value){
    for(const [id,item] of memoryStore.savedItems)if(item.scan_id===row.id&&item.user_id===req.user.id)memoryStore.savedItems.delete(id);
  }
  return sendSuccess(res,mark(row,bucket,value));
});
export default router;
