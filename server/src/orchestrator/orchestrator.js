import { AGENT_NAMES, EXECUTION_STAGES, SCAN_CATEGORIES } from '../config/constants.js';
import { VisionAgent } from '../agents/visionAgent.js';
import { OcrAgent } from '../agents/ocrAgent.js';
import { FoodAgent } from '../agents/foodAgent.js';
import { KnowledgeAgent } from '../agents/knowledgeAgent.js';
import { ResearchAgent } from '../agents/researchAgent.js';
import { ChatAgent } from '../agents/chatAgent.js';
import { structuredAnalysisSchema } from '../schemas/agent.schema.js';
import { eventBus } from '../services/eventBus.service.js';
import { ApiError } from '../utils/apiError.js';
import { classifyInitialIntent, selectFollowUpAgents } from './intentClassifier.js';

export class AIOrchestrator {
  constructor(agentsOverride = null) {
    this.agents = agentsOverride || {
      [AGENT_NAMES.VISION]: new VisionAgent(),
      [AGENT_NAMES.OCR]: new OcrAgent(),
      [AGENT_NAMES.FOOD]: new FoodAgent(),
      [AGENT_NAMES.KNOWLEDGE]: new KnowledgeAgent(),
      [AGENT_NAMES.RESEARCH]: new ResearchAgent(),
      [AGENT_NAMES.CHAT]: new ChatAgent(),
    };
  }

  async analyzeImage({
    scanId,
    userId,
    jobId = null,
    image,
    prompt = '',
    mode = 'auto',
    explicitAgents = null,
    aiProvider = null,
  }) {
    if (jobId) {
      eventBus.emitStage(jobId, {
        stage: EXECUTION_STAGES.UNDERSTANDING,
        agent: 'orchestrator',
        status: 'started',
        message: 'Understanding image and user request...',
      });
    }

    const { intent, primaryAgents } = classifyInitialIntent({ prompt, mode });
    const context = {
      scanId,
      userId,
      jobId,
      image,
      prompt,
      mode,
      visitedAgents: new Set(),
      shared: {},
    };

    const logs = [];
    const agentsUsed = [];
    const collectedSources = [];
    const agentOptions = aiProvider ? { aiProvider } : {};

    // Step 1: Run Vision Agent first unless explicitly omitted
    const runVisionFirst = !explicitAgents || explicitAgents.includes(AGENT_NAMES.VISION);
    if (runVisionFirst) {
      const visionResult = await this.agents[AGENT_NAMES.VISION].run(context, agentOptions);
      logs.push(visionResult.logEntry);
      if (visionResult.data) {
        context.shared.vision = visionResult.data;
        agentsUsed.push(AGENT_NAMES.VISION);
      } else if (visionResult.error?.code === 'AI_PROVIDER_NOT_CONFIGURED') {
        throw visionResult.error;
      }
    }

    // Step 2: Determine controlled secondary agents
    const plannedAgents = explicitAgents
      ? explicitAgents.filter((name) => name !== AGENT_NAMES.VISION && name !== AGENT_NAMES.CHAT)
      : selectFollowUpAgents({
          visionData: context.shared.vision,
          prompt,
          mode,
          alreadyPlanned: primaryAgents,
        }).filter((name) => name !== AGENT_NAMES.VISION && name !== AGENT_NAMES.CHAT);

    // Execute secondary agents (max 3 secondary agents per scan to cap latency/cost)
    const boundedAgents = plannedAgents.slice(0, 3);
    for (const agentName of boundedAgents) {
      const agent = this.agents[agentName];
      if (!agent || context.visitedAgents.has(agentName)) continue;

      const res = await agent.run(context, agentOptions);
      logs.push(res.logEntry);
      if (res.data) {
        context.shared[agentName] = res.data;
        agentsUsed.push(agentName);
      }
      if (Array.isArray(res.sources) && res.sources.length) {
        collectedSources.push(...res.sources);
      }
    }

    if (!agentsUsed.length) {
      throw new ApiError(
        502,
        'ALL_AGENTS_FAILED',
        'Unable to analyze the image. All invoked AI agents failed or timed out.'
      );
    }

    // Step 3: Aggregate and validate final structured output
    if (jobId) {
      eventBus.emitStage(jobId, {
        stage: EXECUTION_STAGES.PREPARING,
        agent: 'orchestrator',
        status: 'started',
        message: 'Preparing structured response...',
      });
    }

    const payload = this.#buildStructuredResponse({
      scanId,
      shared: context.shared,
      agentsUsed,
      sources: collectedSources,
    });

    const validated = structuredAnalysisSchema.safeParse(payload);
    if (!validated.success) {
      throw new ApiError(
        500,
        'OUTPUT_VALIDATION_FAILED',
        'AI response failed structured output validation.',
        validated.error.issues
      );
    }

    if (jobId) {
      eventBus.emitStage(jobId, {
        stage: EXECUTION_STAGES.PREPARING,
        agent: 'orchestrator',
        status: 'completed',
        message: 'Response ready',
      });
      eventBus.completeJob(jobId, validated.data);
    }

    return {
      result: validated.data,
      intent,
      logs,
    };
  }

  async runChat({
    userId,
    conversationId,
    scanContext = null,
    history = [],
    message,
    image = null,
    aiProvider = null,
  }) {
    const context = {
      userId,
      conversationId,
      scanId: scanContext?.scanId || null,
      scanContext,
      history,
      message,
      image,
      visitedAgents: new Set(),
      shared: {},
    };

    const res = await this.agents[AGENT_NAMES.CHAT].run(
      context,
      aiProvider ? { aiProvider } : {}
    );

    if (!res.data) {
      throw res.error || new ApiError(502, 'CHAT_AGENT_FAILED', 'Unable to generate chat reply.');
    }

    return {
      reply: res.data.reply,
      suggestedQuestions: res.data.suggestedQuestions,
      logEntry: res.logEntry,
    };
  }

  #buildStructuredResponse({ scanId, shared, agentsUsed, sources }) {
    const vision = shared.vision || {};
    const ocr = shared[AGENT_NAMES.OCR];
    const food = shared[AGENT_NAMES.FOOD];
    const knowledge = shared[AGENT_NAMES.KNOWLEDGE];
    const research = shared[AGENT_NAMES.RESEARCH];

    const category = SCAN_CATEGORIES.includes(vision.category) ? vision.category : 'general';
    const title = food?.dishName || vision.title || 'Visual Analysis';

    const summaryParts = [];
    if (vision.summary) summaryParts.push(vision.summary);
    if (food?.summary) summaryParts.push(food.summary);
    if (knowledge?.explanation) summaryParts.push(knowledge.explanation);
    if (research?.verifiedSummary) summaryParts.push(research.verifiedSummary);
    if (ocr?.summary && !vision.summary) summaryParts.push(ocr.summary);

    const details = [];
    if (Array.isArray(vision.details)) {
      details.push(...vision.details);
    }
    if (ocr?.extractedText) {
      details.push({
        label: 'Extracted Text',
        value: ocr.extractedText,
        kind: 'ocr',
      });
    }
    if (Array.isArray(ocr?.structuredFields)) {
      details.push(...ocr.structuredFields);
    }
    if (food?.approximateNutrition) {
      details.push(
        {
          label: 'Calories (Approx. Estimate)',
          value: food.approximateNutrition.caloriesRange,
          kind: 'nutrition',
          isEstimate: true,
        },
        {
          label: 'Protein (Approx. Estimate)',
          value: food.approximateNutrition.proteinRange,
          kind: 'nutrition',
          isEstimate: true,
        },
        {
          label: 'Carbohydrates (Approx. Estimate)',
          value: food.approximateNutrition.carbsRange,
          kind: 'nutrition',
          isEstimate: true,
        },
        {
          label: 'Fat (Approx. Estimate)',
          value: food.approximateNutrition.fatRange,
          kind: 'nutrition',
          isEstimate: true,
        }
      );
      if (food.estimatedIngredients?.length) {
        details.push({
          label: 'Likely Ingredients (Approx.)',
          value: food.estimatedIngredients.join(', '),
          kind: 'nutrition',
          isEstimate: true,
        });
      }
    }
    if (Array.isArray(knowledge?.keyFacts)) {
      details.push(...knowledge.keyFacts);
    }

    const questionPool = [
      ...(vision.suggestedQuestions || []),
      ...(knowledge?.suggestedQuestions || []),
    ];
    const suggestedQuestions = Array.from(new Set(questionPool)).slice(0, 4);

    return {
      success: true,
      scanId,
      category,
      title,
      summary: summaryParts.filter(Boolean).join(' ').trim() || 'Visual analysis complete.',
      details: details.filter((item) => item && item.label && item.value),
      agentsUsed,
      suggestedQuestions,
      confidence: typeof vision.confidence === 'number' ? vision.confidence : null,
      sources,
    };
  }
}

export const orchestrator = new AIOrchestrator();
