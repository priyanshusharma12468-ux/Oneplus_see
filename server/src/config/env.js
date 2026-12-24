import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Resolve local files independently of the directory used to launch the API.
// Hosted functions must use deployment secrets, never bundled dotenv files.
if (process.env.VERCEL !== '1') {
  dotenv.config({path:[fileURLToPath(new URL('../../.env',import.meta.url)),fileURLToPath(new URL('../../.env.clerk.local',import.meta.url)),'.env']});
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().default('osee-scans'),
  GOOGLE_API_KEY: z.string().trim().optional().default(''),
  GEMINI_API_KEY: z.string().trim().optional().default(''),
  YOUTUBE_API_KEY: z.string().trim().optional().default(''),
  SERPAPI_API_KEY: z.string().trim().optional().default(''),
  SIMULATION_OPENAI_API_KEY: z.string().trim().default(''),
  SIMULATION_OPENAI_MODEL: z.string().trim().min(1).default('gpt-image-2.5-flare'),
  GEMINI_IMAGE_MODEL: z.string().default('gemini-3.1-flash-image'),
  GEMINI_EMBEDDING_MODEL: z.string().trim().optional(),
  GEMINI_MODEL_FAST: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_MODEL_REASONING: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_MODEL_FALLBACK: z.string().default('gemini-3-flash-preview'),
  GEMINI_BACKUP_MODELS: z
    .string()
    .default('gemini-flash-lite-latest,gemini-3.5-flash'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(200),
  AI_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(80),
  PUBLIC_AI_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(80),
  AI_STANDARD_TOKENS: z.coerce.number().int().min(1024).max(8192).default(3072),
  AI_DEEP_TOKENS: z.coerce.number().int().min(2048).max(16384).default(6144),
  AGENT_TIMEOUT_MS: z.coerce.number().int().positive().default(25000),
  AGENT_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(1),
});

function isPlaceholder(value) {
  if (!value) return true;
  return (
    value.includes('your-project-ref') ||
    value.includes('your-supabase-') ||
    /^your-(google|gemini|youtube)-api-key$/i.test(value) ||
    value.includes('your-serpapi-api-key')
  );
}

export function loadConfig(source = process.env) {
  const parsed = envSchema.parse({
    ...source,
    SUPABASE_URL: source.SUPABASE_URL || source.VITE_SUPABASE_URL,
    SUPABASE_ANON_KEY: source.SUPABASE_ANON_KEY || source.SUPABASE_PUBLISHABLE_KEY ||
      source.VITE_SUPABASE_ANON_KEY || source.VITE_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY || source.SUPABASE_SECRET_KEY,
  });
  const sharedKey = isPlaceholder(parsed.GOOGLE_API_KEY) ? '' : parsed.GOOGLE_API_KEY;
  if (isPlaceholder(parsed.GEMINI_API_KEY)) parsed.GEMINI_API_KEY = sharedKey;
  if (isPlaceholder(parsed.YOUTUBE_API_KEY)) parsed.YOUTUBE_API_KEY = sharedKey;
  const corsOrigins = parsed.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const backupModels = parsed.GEMINI_BACKUP_MODELS.split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  return {
    ...parsed,
    corsOrigins,
    backupModels,
    isSupabaseConfigured: Boolean(
      !isPlaceholder(parsed.SUPABASE_URL) &&
        !isPlaceholder(parsed.SUPABASE_ANON_KEY) &&
        !isPlaceholder(parsed.SUPABASE_SERVICE_ROLE_KEY)
    ),
    isGeminiConfigured: Boolean(!isPlaceholder(parsed.GEMINI_API_KEY)),
    isSerpApiConfigured: Boolean(!isPlaceholder(parsed.SERPAPI_API_KEY)),
  };
}

export const config = loadConfig();
