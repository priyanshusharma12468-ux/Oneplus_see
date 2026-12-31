export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export const MIME_EXTENSION_MAP = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export const SCAN_CATEGORIES = [
  'person',
  'object',
  'document',
  'food',
  'product',
  'landmark',
  'plant',
  'animal',
  'medicine',
  'electronics',
  'book',
  'fashion',
  'vehicle',
  'code',
  'general',
];

export const AGENT_NAMES = {
  VISION: 'vision-agent',
  OCR: 'ocr-agent',
  FOOD: 'food-agent',
  KNOWLEDGE: 'knowledge-agent',
  RESEARCH: 'research-agent',
  COMPARE: 'compare-agent',
  CHAT: 'chat-agent',
};

export const EXECUTION_STAGES = {
  UNDERSTANDING: 'Understanding image',
  IDENTIFYING: 'Identifying objects',
  COMPARING: 'Comparing items',
  EXTRACTING: 'Extracting information',
  KNOWLEDGE: 'Gathering knowledge',
  PREPARING: 'Preparing response',
};

// Approximate token pricing per 1M tokens (USD) for internal telemetry tracking
export const MODEL_PRICING_PER_MILLION = {
  'gemini-2.5-flash': { input: 0.15, output: 0.6 },
  'gemini-2.5-pro': { input: 1.25, output: 10.0 },
  'gemini-3.5-flash': { input: 0.15, output: 0.6 },
  'gemini-3.5-flash-lite': { input: 0.075, output: 0.3 },
  'gemini-3.8-flash': { input: 0.15, output: 0.6 },
};
