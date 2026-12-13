import { config } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

export function simulationProvider() {
  return config.SIMULATION_OPENAI_API_KEY ? 'openai' : 'gemini';
}

// Only the simulation edit request can use this credential. Do not retry a
// failed edit with a different provider or send another copy of the photo.
export async function editWithOpenAI({source,mask,reference,prompt}) {
  if ([source,mask].some(img=>img.mimeType!=='image/png' || img.buffer.length<26)
    || !source.buffer.subarray(16,24).equals(mask.buffer.subarray(16,24))
    || ![4,6].includes(mask.buffer[25])) {
    throw new ApiError(400,'INVALID_MASK','Use a matching PNG photo and transparent selection.');
  }
  const form=new FormData();
  form.append('model',config.SIMULATION_OPENAI_MODEL);
  form.append('prompt',prompt);
  form.append('output_format','jpeg');
  form.append('quality','medium');
  const upload=(field,img,name)=>form.append(field,new Blob([img.buffer],{type:img.mimeType}),name);
  upload('image[]',source,'photo.png');
  if(reference) upload('image[]',reference,'reference.'+reference.mimeType.split('/')[1]);
  upload('mask',mask,'selection.png');
  const signal=AbortSignal.timeout(52000);
  try {
    const response=await fetch('https://api.openai.com/v1/images/edits',{
      method:'POST',body:form,signal,
      headers:{Authorization:'Bearer '+config.SIMULATION_OPENAI_API_KEY},
    });
    if(response.status===429) throw new ApiError(429,'EDIT_LIMIT','OpenAI image editing has reached its usage limit.');
    if([401,403,404].includes(response.status)) throw new ApiError(503,'EDIT_ACCESS','Check the OpenAI simulation key and image model access.');
    if(response.status===400) throw new ApiError(422,'EDIT_REJECTED','The image edit was declined. Try a different selection or description.');
    if(!response.ok) throw new ApiError(502,'EDIT_UNAVAILABLE','OpenAI image editing is unavailable.');
    const data=(await response.json()).data?.[0]?.b64_json;
    if(typeof data!=='string' || !data) throw new ApiError(502,'NO_RENDER','The image editor returned no picture.');
    return Buffer.from(data,'base64');
  } catch(error) {
    if(error instanceof ApiError) throw error;
    if(signal.aborted) throw new ApiError(504,'EDIT_TIMEOUT','The simulation timed out. Try a simpler edit.');
    throw new ApiError(502,'EDIT_UNAVAILABLE','Could not reach the image editor.');
  }
}
