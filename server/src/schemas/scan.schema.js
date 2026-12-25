import { intelligenceField } from '../orchestrator/adaptive.js';
import { z } from 'zod';

const interests={
  Technology:'hardware, features and compatibility',Education:'core concepts and examples',
  Shopping:'value, price context and alternatives',Travel:'local context and travel uses',
  Food:'ingredients and culinary uses',Science:'evidence and underlying principles',
  Fashion:'style, materials and pairing',Nature:'habitat and natural features',
  Engineering:'components, design and mechanical tradeoffs',
};
const styles={simple:'Use everyday words and explain jargon.',professional:'Use a clear professional overview.',
  academic:'Explain with formal definitions, evidence and assumptions.',technical:'Give precise technical detail with relevant units.',auto:'Adapt vocabulary and depth to the subject.'};
export function explanationGuidance({interests:choices=[],explanationStyle='auto'}){
  const focus=choices.map(key=>interests[key]).join('; ');
  return '\n'+styles[explanationStyle]+(focus?' Prioritize relevant details on '+focus+'.':'')+
    ' Answer the explicit question first. Never invent specifications or prices. Preserve safety guidance and output format.';
}

export const scanRequestBodySchema = z.object({
  intelligence: intelligenceField,
  translationTarget: z.enum(['Hindi','English','Spanish','French','German','Japanese','Arabic','Tamil',
    'Telugu','Bengali','Chinese','Korean','Italian','Portuguese','Russian','Marathi','Kannada',
    'Gujarati','Malayalam','Punjabi','Urdu','Thai','Turkish','Dutch','Indonesian']).optional(),
  interests:z.string().max(120).default('').transform(value=>value?value.split(','):[])
    .pipe(z.array(z.enum(Object.keys(interests))).max(9)),
  explanationStyle:z.enum(Object.keys(styles)).default('auto'),
  prompt: z.string().trim().max(1000).optional().default(''),
  mode: z.enum(['auto', 'compare', 'vision', 'ocr', 'food', 'product']).optional().default('auto'),
  compareLayout: z.enum(['single', 'two']).optional().default('single'),
});

export const scanIdParamSchema = z.object({
  id: z.string().uuid('Invalid scan ID format.'),
});

export const listScansQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(40).optional().default(''),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
  offset: z.coerce.number().int().min(0).optional().default(0),
});
