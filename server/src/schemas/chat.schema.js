import { intelligenceField } from '../orchestrator/adaptive.js';
import { z } from 'zod';

const optionalUuidField = z.preprocess(
  (v) => (v === '' || v === 'null' || v === undefined ? null : v),
  z.string().uuid().optional().nullable()
);

export const chatRequestSchema = z.object({
  intelligence: intelligenceField,
  conversationId: optionalUuidField,
  regenerate:z.string().uuid().optional(),
  scanId: optionalUuidField,
  objectIndex:z.preprocess(v=>typeof v==='string'&&/^[0-5]$/.test(v)?Number(v):v,z.number().int().min(0).max(5).optional()),
  message: z.string().trim().max(4000).optional().default(''),
});

export const conversationIdParamSchema = z.object({
  id: z.string().uuid('Invalid conversation ID format.'),
});
