import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/env.js';
import { GeminiAIProvider } from '../src/services/aiProvider.service.js';

test('Gemini provider falls back to the configured model after a 503', async () => {
  const provider = new GeminiAIProvider('test-api-key');
  const modelsUsed = [];
  provider.client.models.generateContent = async ({ model }) => {
    modelsUsed.push(model);
    if (modelsUsed.length === 1) {
      const error = new Error('503 UNAVAILABLE');
      error.status = 503;
      throw error;
    }

    return {
      text: '{}',
      usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 },
    };
  };

  const result = await provider.generate({ prompt: 'Analyze this image.' });

  assert.deepEqual(modelsUsed, [config.GEMINI_MODEL_FAST, config.GEMINI_MODEL_FALLBACK]);
  assert.deepEqual(result.parsedJson, {});
  assert.equal(result.usage.inputTokens, 4);
});

test('Gemini provider reports a clear error when its fallback is also unavailable', async () => {
  const provider = new GeminiAIProvider('test-api-key');
  let requestCount = 0;
  provider.client.models.generateContent = async () => {
    requestCount += 1;
    const error = new Error('503 UNAVAILABLE');
    error.status = 503;
    throw error;
  };

  await assert.rejects(
    provider.generate({ prompt: 'Analyze this image.' }),
    (error) =>
      error.statusCode === 503 &&
      error.code === 'AI_PROVIDER_UNAVAILABLE' &&
      /temporarily busy/i.test(error.message)
  );
  assert.equal(requestCount, 2);
});
