import { z } from 'zod';
import { config } from '../config/env.js';
import { createUserScopedClient } from '../config/supabase.js';
import { getAIProvider } from '../services/aiProvider.service.js';
import { ApiError } from '../utils/apiError.js';

const text = z.string().trim().min(1).max(320);
export const memoryRequest = z.discriminatedUnion('action',[
  z.object({action:z.literal('index'),id:z.string().uuid(),text,days:z.number().int().min(1).max(90)}).strict(),
  z.object({action:z.literal('match'),text}).strict(),
  z.object({action:z.literal('clear'),id:z.string().uuid().optional()}).strict(),
]);

export async function memoryController(req,res,next) {
  try {
    if (!req.accessToken) throw new ApiError(403,'ACCOUNT_REQUIRED','Cloud indexing requires a signed-in Supabase account.');
    const db = createUserScopedClient(req.accessToken);
    const {action,id,text,days} = req.body;
    let result;
    if (action==='clear') {
      let query=db.from('memory_index').delete().eq('owner_id',req.user.id);
      if (id) query=query.eq('note_id',id);
      result=await query;
    } else {
      const model = config.GEMINI_EMBEDDING_MODEL;
      const client = getAIProvider().client;
      if (!model || !client) throw new ApiError(503,'INDEX_OFF','Semantic indexing is not configured.');
      const response=await client.models.embedContent({
        model, contents:text, config:{outputDimensionality:768,httpOptions:{timeout:3500}},
      });
      const vector=response.embeddings?.[0]?.values;
      if (!Array.isArray(vector) || vector.length!==768 || !vector.every(Number.isFinite)) {
        throw new ApiError(502,'INDEX_OUTPUT','Invalid embedding response.');
      }
      result = action==='match'
        ? await db.rpc('find_memory',{query_vector:vector,model_name:model})
        : await db.from('memory_index').upsert({
          owner_id:req.user.id,note_id:id,model,embedding:vector,
          expires_at:new Date(Date.now()+days*86400000).toISOString(),
        });
    }
    if (result.error) throw new ApiError(503,'INDEX_UNAVAILABLE','Check the memory index migration and permissions.');
    res.json({ids:(result.data||[]).map(row=>row.note_id)});
  } catch(error) {
    next(error instanceof ApiError ? error : new ApiError(503,'INDEX_FAILED','Could not access semantic memory.'));
  }
}
