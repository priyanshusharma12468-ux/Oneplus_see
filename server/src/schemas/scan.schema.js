import { z } from 'zod';

export const scanRequestBodySchema = z.object({
  prompt: z.string().trim().max(1000).optional().default(''),
  mode: z.enum(['auto', 'vision', 'ocr', 'food', 'product']).optional().default('auto'),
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
