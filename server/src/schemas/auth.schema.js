import { z } from 'zod';

export const usernameSchema=z.string().trim().min(3).max(32)
  .regex(/^(?=.*[a-zA-Z])[a-zA-Z0-9._!#$+@-]+$/, 'Use letters, digits and . _ ! # $ + @ -')
  .transform(value=>value.toLowerCase());
export const accountSchema=z.object({
  username:usernameSchema,
  password:z.string().min(8).max(128),
  fullName:z.string().trim().min(1).max(60).optional(),
});

export const registerSchema = z.object({
  email: z.string().email('Please provide a valid email address.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
  fullName: z.string().trim().min(1).max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().email('Please provide a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  preferences: z
    .object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      notifications: z.boolean().optional(),
      saveHistory: z.boolean().optional(),
    })
    .optional(),
});
