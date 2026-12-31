import { generationLimits } from '../orchestrator/adaptive.js';
import {boundary} from '../orchestrator/intelligence.js';
import { GoogleGenAI } from '@google/genai';
import { MODEL_PRICING_PER_MILLION } from '../config/constants.js';
import { config } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import {logger} from '../utils/logger.js';

function estimateCostUsd(model, inputTokens = 0, outputTokens = 0) {
  const pricing = MODEL_PRICING_PER_MILLION[model] || MODEL_PRICING_PER_MILLION['gemini-2.5-flash'];
  const cost =
    (inputTokens / 1_000_000) * pricing.input +
    (outputTokens / 1_000_000) * pricing.output;
  return Number(cost.toFixed(6));
}

function unwrapJsonObject(parsed) {
  if (Array.isArray(parsed)) {
    return parsed[0] && typeof parsed[0] === 'object' ? parsed[0] : null;
  }
  return parsed && typeof parsed === 'object' ? parsed : null;
}

function safeParseJson(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  const unwrapped = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return unwrapJsonObject(JSON.parse(unwrapped));
  } catch {
    const start = unwrapped.indexOf('{');
    const end = unwrapped.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return unwrapJsonObject(JSON.parse(unwrapped.slice(start, end + 1)));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function extractGroundingSources(response, includeEvidence) {
  const metadata=response?.candidates?.[0]?.groundingMetadata;
  const chunks = metadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set();
  const sources = [];
  for (const chunk of chunks) {
    const web = chunk?.web;
    if (web?.uri && !seen.has(web.uri)) {
      seen.add(web.uri);
      sources.push({
        title: web.title || web.uri,
        url: web.uri,
        origin: 'retrieved',
        ...(includeEvidence && {support: (metadata.groundingSupports || [])
          .filter(item=>item.groundingChunkIndices?.some(i=>chunks[i]?.web?.uri===web.uri))
          .map(item=>item.segment?.text).filter(Boolean)}),
      });
    }
  }
  return sources;
}

function isAuthError(error) {
  return (
    error?.status === 401 ||
    error?.statusCode === 401 ||
    error?.status === 403 ||
    error?.statusCode === 403 ||
    /PERMISSION_DENIED|API_KEY_INVALID|reported as leaked|API key not valid/i.test(error?.message || '')
  );
}

function toAuthApiError(error) {
  const rawMessage = String(error?.message || '');
  if (/reported as leaked/i.test(rawMessage)) {
    return new ApiError(
      502,
      'AI_PROVIDER_AUTH_ERROR',
      'Gemini API key was reported as leaked and blocked by Google. Generate a fresh key in Google AI Studio and update Vercel Environment Variables.'
    );
  }
  return new ApiError(
    502,
    'AI_PROVIDER_AUTH_ERROR',
    'Gemini API key is invalid or lacks permission. Verify GEMINI_API_KEY in backend environment variables.'
  );
}

function isTemporaryUnavailableError(error) {
  return (
    error?.status === 503 ||
    error?.statusCode === 503 ||
    error?.code === 503 ||
    error?.status === 500 ||
    error?.statusCode === 500 ||
    error?.status === 502 ||
    error?.statusCode === 502 ||
    error?.status === 504 ||
    error?.statusCode === 504 ||
    error?.status === 429 ||
    error?.statusCode === 429 ||
    error?.status === 404 ||
    error?.statusCode === 404 ||
    error?.code === 'MODEL_TIMEOUT' ||
    error?.code === 'ECONNRESET' ||
    error?.code === 'ETIMEDOUT' ||
    /500|502|503|504|429|UNAVAILABLE|INTERNAL|high demand|RESOURCE_EXHAUSTED|NOT_FOUND|fetch failed|network|socket/i.test(
      error?.message || ''
    )
  );
}

async function streamAnswer(client,params,onText){
  const stream=await client.models.generateContentStream(params);
  let text='',usageMetadata;
  for await(const chunk of stream){
    text+=chunk.text||'';
    usageMetadata=chunk.usageMetadata||usageMetadata;
    onText(text);
  }
  return {text,usageMetadata};
}

async function generateWithTimeout(client, params, timeoutMs = 10000, signal, onText) {
  let timer;
  const controller = new AbortController();
  try {
    const request={...params,config:{...params.config,abortSignal:signal ? AbortSignal.any([signal,controller.signal]) : controller.signal}};
    return await Promise.race([
      onText && client.models.generateContentStream ? streamAnswer(client,request,onText) : client.models.generateContent(request),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('Gemini model call timed out.');
          err.code = 'MODEL_TIMEOUT';
          reject(err);
          controller.abort();
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class GeminiAIProvider {
  constructor(apiKey = config.GEMINI_API_KEY, options = {}) {
    this.apiKey = apiKey;
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;
    this.backupModels = Array.isArray(options.backupModels)
      ? options.backupModels
      : apiKey === 'test-api-key' || config.NODE_ENV === 'test'
        ? []
        : config.backupModels || ['gemini-flash-lite-latest', 'gemini-3.5-flash'];
  }

  get name() {
    return 'gemini';
  }

  isConfigured() {
    return Boolean(this.client);
  }

  async editImage({ images, prompt }) {
    if (!this.client) throw new ApiError(503, 'AI_PROVIDER_NOT_CONFIGURED', 'Image editing needs a Gemini API key on the server.');
    const parts = images.map(({ buffer, mimeType }) => ({
      inlineData: { mimeType, data: buffer.toString('base64') },
    }));
    try {
      const response = await generateWithTimeout(this.client, {
        model: config.GEMINI_IMAGE_MODEL,
        contents: [{ role: 'user', parts: [...parts, { text: prompt }] }],
        config: { responseModalities: ['IMAGE'] },
      }, 52000);
      const output = response.candidates?.[0]?.content?.parts?.find(p => !p.thought && p.inlineData?.data);
      if (!output) throw new ApiError(422, 'NO_RENDER', 'No edit was produced. Try a different selection or description.');
      return Buffer.from(output.inlineData.data, 'base64');
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (isAuthError(error)) throw new ApiError(503, 'EDIT_ACCESS', 'The server needs access to the Gemini image model.');
      if (error.status === 429) throw new ApiError(429, 'EDIT_LIMIT', 'Image editing is at its usage limit. Try later.');
      throw new ApiError(502, 'EDIT_UNAVAILABLE', 'Image editing is unavailable. Try again later.');
    }
  }

  async *shoppingStream({model,systemInstruction,prompt,signal}) {
    if (!this.client) throw new ApiError(503,'AI_PROVIDER_NOT_CONFIGURED','Gemini is not configured.');
    const stream=await this.client.models.generateContentStream({
      model,contents:prompt,config:{systemInstruction:boundary+' '+systemInstruction,temperature:0,maxOutputTokens:9000,
        abortSignal:AbortSignal.any([signal,AbortSignal.timeout(50000)])}
    });
    for await (const part of stream) if(part.text) yield part.text;
  }

  async generate(options) {
    const start=performance.now();
    let firstTokenMs,usage;
    try{
      const result=await this.generateResponse({...options,onText:options.onText?text=>{
        if(text && firstTokenMs===undefined)firstTokenMs=Math.round(performance.now()-start);
        options.onText(text);
      }:undefined});
      usage=result.usage;
      return result;
    }finally{
      if(process.env.LUMINOUS_AI_METRICS==='true'){
        logger.info('ai_request',{
          kind:options.shopping?'shopping':options.learning?'learning':options.useSearchGrounding?'research':
            options.image||options.images?.length?'vision':'text',
          success:Boolean(usage),durationMs:Math.round(performance.now()-start),firstTokenMs,
          inputTokens:usage?.inputTokens,outputTokens:usage?.outputTokens,estimatedCostUsd:usage?.estimatedCostUsd,
        });
      }
    }
  }

  async generateResponse({
    model = config.GEMINI_MODEL_FAST,
    systemInstruction,
    prompt,
    image,
    images = [],
    history = [],
    responseMimeType = 'application/json', responseSchema,
    temperature = 0.2,
    useSearchGrounding = false,
    includeEvidence = false,
    reasoning, signal, onText, learning = false, shopping = false,
  }) {
    if (!this.client) {
      throw new ApiError(
        503,
        'AI_PROVIDER_NOT_CONFIGURED',
        'Gemini API key is not configured on the backend.'
      );
    }

    const parts = [];
    const imageList = Array.isArray(images) && images.length > 0 ? images : image ? [image] : [];
    for (const img of imageList) {
      if (img?.buffer && img?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.buffer.toString('base64'),
          },
        });
      }
    }
    if (prompt) {
      parts.push({ text: prompt });
    }

    const contents = [
      ...history.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      })),
      { role: 'user', parts },
    ];

    const generationConfig = {
      systemInstruction:boundary+' '+(systemInstruction||''),
      temperature,
    };

    if (useSearchGrounding) {
      generationConfig.tools = [{ googleSearch: {} }];
    } else if (responseMimeType) {
      generationConfig.responseMimeType = responseMimeType;
      if(responseSchema)generationConfig.responseSchema=responseSchema;
    }

    const candidateModels = [
      model,
      ...(shopping?this.backupModels:[]),
      config.GEMINI_MODEL_FALLBACK,
      ...this.backupModels,
    ].filter((name, index, arr) => Boolean(name) && arr.indexOf(name) === index);

    let responseModel = candidateModels[0];
    let response;
    let lastError = null;

    for (let i = 0; i < candidateModels.length; i += 1) {
      responseModel = candidateModels[i];
      signal?.throwIfAborted();
      const attemptTimeoutMs = learning ? 18000 : shopping ? (useSearchGrounding?18000:28000) : i === 0 ? 7500 : 10000;
      try {
        response = await generateWithTimeout(
          this.client,
          {
            model: responseModel,
            contents,
            config: {...generationConfig,...generationLimits(responseModel, reasoning),...(shopping && {maxOutputTokens:5500}),...(responseSchema && {maxOutputTokens:6000})},
          },
          attemptTimeoutMs, signal, onText
        );
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        if (isAuthError(error)) {
          throw toAuthApiError(error);
        }
        const hasNext = i < candidateModels.length - 1 && (!shopping || i===0);
        if (!isTemporaryUnavailableError(error) || !hasNext) {
          break;
        }
        // Brief pause before next healthy fallback model to clear burst 503/429 spikes
        await new Promise((resolve) => setTimeout(resolve, Math.min(1800,250 * 2 ** i) + Math.random()*125));
      }
    }

    if (lastError) {
      if (isAuthError(lastError)) {
        throw toAuthApiError(lastError);
      }
      if (lastError?.code === 'MODEL_TIMEOUT' && candidateModels.length > 1) {
        throw new ApiError(
          504,
          'AI_TIMEOUT',
          'Gemini is temporarily busy and timed out. Please try again in a moment.'
        );
      }
      if (
        lastError?.status === 429 ||
        lastError?.statusCode === 429 ||
        /429|RESOURCE_EXHAUSTED/i.test(lastError?.message || '')
      ) {
        throw new ApiError(
          429,
          'AI_RATE_LIMITED',
          'Gemini is temporarily busy (rate limit reached). Please wait a few seconds and retry.'
        );
      }
      if (isTemporaryUnavailableError(lastError) && candidateModels.length > 1) {
        throw new ApiError(
          503,
          'AI_PROVIDER_UNAVAILABLE',
          'Gemini is temporarily busy. Please try again in a few moments.'
        );
      }
      throw lastError;
    }

    const text = response?.text || '';
    const inputTokens = response?.usageMetadata?.promptTokenCount || 0;
    const outputTokens = (response?.usageMetadata?.candidatesTokenCount || 0) + (response?.usageMetadata?.thoughtsTokenCount || 0);

    return {
      text,
      parsedJson: safeParseJson(text),
      usage: {
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateCostUsd(responseModel, inputTokens, outputTokens),
      },
      ...(shopping && {searchEntry:response.candidates?.[0]?.groundingMetadata?.searchEntryPoint?.renderedContent}),
      groundingSources: extractGroundingSources(response,includeEvidence),
    };
  }
}

let activeProvider = new GeminiAIProvider();

export function getAIProvider() {
  return activeProvider;
}

export function setAIProvider(provider) {
  activeProvider = provider;
}
