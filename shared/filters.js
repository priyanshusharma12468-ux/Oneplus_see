import {z} from 'zod';
const field=z.string().trim().max(180).refine(s=>!/(?:https?:\/\/|www\.|javascript:)/i.test(s));
export const term=field.refine(s=>s.length>0);
const terms=z.array(term).max(12).default([]);
export const money=z.number().finite().min(1).max(1e9).multipleOf(.01);
export const requirements=z.object({
  category:field.default(''), min:money.nullish(), max:money.nullish(),
  onlyBrand:field.default(""),without:terms,brands:terms, exclude:terms, retailers:terms, must:terms, optional:terms,
  specs:z.array(z.object({name:term,value:field})).max(14).default([]),
  purpose:field.default(''), performance:field.default(''), years:z.number().int().min(1).max(50).nullish(),
  notes:z.string().trim().max(600).default(''), flexible:z.boolean().default(false),
  priority:z.enum(['Balanced','Value','Performance','Durability','Reviews','Battery']).default('Balanced'),
  region:z.enum(['IN','US','GB','AU','CA','DE']).default('IN'),
}).refine(r=>!r.max||!r.min||r.min<=r.max);
