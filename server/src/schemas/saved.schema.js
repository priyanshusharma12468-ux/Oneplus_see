import { z } from 'zod';

export const saveItemSchema = z.object({
  scanId: z.string().uuid('Invalid scan ID.'),
  scanResultId: z.string().uuid('Invalid scan result ID.').optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
});

export const savedIdParamSchema = z.object({
  id: z.string().uuid('Invalid saved item ID format.'),
});
