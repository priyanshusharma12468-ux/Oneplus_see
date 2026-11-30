import { z } from 'zod';

export const chatRequestSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  scanId: z.string().uuid().optional().nullable(),
  message: z.string().trim().min(1, 'Message cannot be empty.').max(4000),
});

export const conversationIdParamSchema = z.object({
  id: z.string().uuid('Invalid conversation ID format.'),
});
