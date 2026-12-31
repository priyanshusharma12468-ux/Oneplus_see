import { config } from '../config/env.js';
import { getAIProvider } from '../services/aiProvider.service.js';
import { eventBus } from '../services/eventBus.service.js';
import { logger } from '../utils/logger.js';
import { withRetry, withTimeout } from '../utils/retry.js';

export class BaseAgent {
  constructor({ name, stage, model = config.GEMINI_MODEL_FAST }) {
    this.name = name;
    this.stage = stage;
    this.model = model;
  }

  async run(context, options = {}) {
    const { jobId, scanId, userId, conversationId = null, visitedAgents } = context;

    if (visitedAgents) {
      if (visitedAgents.has(this.name)) {
        throw new Error(`Circular agent invocation prevented for ${this.name}`);
      }
      visitedAgents.add(this.name);
    }

    const startedAt = Date.now();
    if (jobId) {
      eventBus.emitStage(jobId, {
        stage: this.stage,
        agent: this.name,
        status: 'started',
        message: `${this.stage}...`,
      });
    }

    const aiProvider = options.aiProvider || getAIProvider();

    try {
      const result = await withRetry(
        () =>
          withTimeout(
            () => this.execute(context, aiProvider),
            options.timeoutMs || config.AGENT_TIMEOUT_MS,
            this.name
          ),
        {
          maxRetries: options.maxRetries ?? config.AGENT_MAX_RETRIES,
          shouldRetry: (err) => {
            if(context.signal?.aborted || err?.name==='AbortError')return false;
            if (
              err?.code === 'AI_PROVIDER_NOT_CONFIGURED' ||
              err?.code === 'AI_PROVIDER_AUTH_ERROR' ||
              err?.code === 'AI_PROVIDER_UNAVAILABLE' ||
              err?.code === 'AI_RATE_LIMITED' ||
              err?.code === 'AI_TIMEOUT' ||
              err?.code === 'TIMEOUT_ERROR' ||
              err?.code === 'MODEL_TIMEOUT' ||
              err?.status === 400 ||
              err?.status === 401 ||
              err?.status === 403 ||
              err?.status === 404 ||
              err?.status === 429 ||
              err?.status === 503 ||
              err?.statusCode === 400 ||
              err?.statusCode === 401 ||
              err?.statusCode === 403 ||
              err?.statusCode === 404 ||
              err?.statusCode === 429 ||
              err?.statusCode === 503
            ) {
              return false;
            }
            return true;
          },
        }
      );

      const durationMs = Date.now() - startedAt;
      const usage = result?.usage || { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 };

      if (jobId) {
        eventBus.emitStage(jobId, {
          stage: this.stage,
          agent: this.name,
          status: 'completed',
          message: `${this.stage} complete`,
          meta: { durationMs },
        });
      }

      const logEntry = {
        scan_id: scanId || null,
        conversation_id: conversationId,
        user_id: userId,
        agent_name: this.name,
        stage: this.stage,
        status: 'completed',
        duration_ms: durationMs,
        input_tokens: usage.inputTokens || 0,
        output_tokens: usage.outputTokens || 0,
        estimated_cost_usd: usage.estimatedCostUsd || 0,
        error_message: null,
      };

      return {
        data: result.data,
        usage,
        sources: result.sources || [],
        logEntry,
      };
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      logger.warn('agent_execution_failed', {
        agent: this.name,
        scanId,
        durationMs,
        error: error.code || 'AGENT_FAILED',
      });

      if (jobId) {
        eventBus.emitStage(jobId, {
          stage: this.stage,
          agent: this.name,
          status: 'failed',
          message: `${this.name} encountered an issue`,
        });
      }

      const logEntry = {
        scan_id: scanId || null,
        conversation_id: conversationId,
        user_id: userId,
        agent_name: this.name,
        stage: this.stage,
        status: 'failed',
        duration_ms: durationMs,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
        error_message: error.code || 'AGENT_FAILED',
      };

      return {
        data: null,
        error,
        usage: { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
        sources: [],
        logEntry,
      };
    }
  }

  // eslint-disable-next-line no-unused-vars
  async execute(context, aiProvider) {
    throw new Error(`Agent ${this.name} must implement execute(context, aiProvider).`);
  }
}
