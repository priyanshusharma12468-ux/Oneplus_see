import {unique} from '../../../shared/recommendations.js';
import { routeRequest } from './intelligence.js';
import { AGENT_NAMES, EXECUTION_STAGES, SCAN_CATEGORIES } from '../config/constants.js';
import { VisionAgent } from '../agents/visionAgent.js';
import { OcrAgent } from '../agents/ocrAgent.js';
import { FoodAgent } from '../agents/foodAgent.js';
import { KnowledgeAgent } from '../agents/knowledgeAgent.js';
import { ResearchAgent } from '../agents/researchAgent.js';
import { CompareAgent } from '../agents/compareAgent.js';
import { ChatAgent } from '../agents/chatAgent.js';
import { structuredAnalysisSchema } from '../schemas/agent.schema.js';
import { eventBus } from '../services/eventBus.service.js';
import { ApiError } from '../utils/apiError.js';
import { selectFollowUpAgents } from './intentClassifier.js';

const BUYABLE_CATEGORIES = new Set(['product', 'electronics', 'fashion', 'book', 'medicine']);
const NON_BUYABLE_TITLE_RE = /^(blank image|solid .*color|visual subject|visual analysis|screenshot|selfie|landscape)$/i;

function buildBuyInfo({ category, title, vision, sources }) {
  const cleanTitle = String(title || '').trim();
  const explicitQuery = String(vision.buySearchQuery || '').trim();
  const availableOnline =
    Boolean(vision.isBuyableProduct) ||
    (BUYABLE_CATEGORIES.has(category) && Boolean(cleanTitle) && !NON_BUYABLE_TITLE_RE.test(cleanTitle));

  if (!availableOnline) {
    return null;
  }

  const searchQuery = explicitQuery || cleanTitle;
  if (!searchQuery || NON_BUYABLE_TITLE_RE.test(searchQuery)) {
    return null;
  }

  const encoded = encodeURIComponent(searchQuery);
  const links = [];

  // Include grounded external product/store links if ResearchAgent returned any
  if (Array.isArray(sources)) {
    for (const src of sources) {
      if (src?.origin === 'retrieved' && typeof src?.url === 'string' && /^https?:\/\//i.test(src.url)) {
        let host = 'Official / Web';
        try {
          host = new URL(src.url).hostname.replace(/^www\./, '');
        } catch {
          // keep fallback label
        }
        links.push({
          store: host,
          label: src.title ? src.title.slice(0, 48) : `View on ${host}`,
          url: src.url,
          kind: 'direct',
        });
        if (links.length >= 2) break;
      }
    }
  }

  links.push(
    {
      store: 'Amazon',
      label: 'Buy on Amazon',
      url: `https://www.amazon.in/s?k=${encoded}`,
      kind: 'search',
    },
    {
      store: 'Flipkart',
      label: 'Buy on Flipkart',
      url: `https://www.flipkart.com/search?q=${encoded}`,
      kind: 'search',
    },
    {
      store: 'Google Shopping',
      label: 'Compare Prices',
      url: `https://www.google.com/search?tbm=shop&q=${encoded}`,
      kind: 'search',
    }
  );

  return {
    availableOnline: true,
    productName: cleanTitle || searchQuery,
    searchQuery,
    estimatedPrice: vision.estimatedPriceRange || null,
    links,
  };
}

export class AIOrchestrator {
  constructor(agentsOverride = null) {
    this.agents = agentsOverride || {
      [AGENT_NAMES.VISION]: new VisionAgent(),
      [AGENT_NAMES.OCR]: new OcrAgent(),
      [AGENT_NAMES.FOOD]: new FoodAgent(),
      [AGENT_NAMES.KNOWLEDGE]: new KnowledgeAgent(),
      [AGENT_NAMES.RESEARCH]: new ResearchAgent(),
      [AGENT_NAMES.COMPARE]: new CompareAgent(),
      [AGENT_NAMES.CHAT]: new ChatAgent(),
    };
  }

  async analyzeImage({
    scanId,
    userId,
    jobId = null,
    image,
    secondImage = null,
    intelligence,
    translationTarget,
    guidance = '',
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

    const { intent, primaryAgents, strategy } = routeRequest(prompt, mode, intelligence);
    const context = {
      scanId,
      userId,
      jobId,
      image,
      secondImage,
      translationTarget: mode === 'auto' ? translationTarget : undefined,
      strategy,
      guidance,
      prompt,
      mode,
      visitedAgents: new Set(),
      shared: {},
    };

    const logs = [];
    const agentsUsed = [];
    const collectedSources = [];
    const agentOptions = aiProvider ? { aiProvider } : {};

    if (mode === 'compare' && !explicitAgents && this.agents[AGENT_NAMES.COMPARE]) {
      const compareRes = await this.agents[AGENT_NAMES.COMPARE].run(context, agentOptions);
      logs.push(compareRes.logEntry);
      if (compareRes.data) {
        context.shared.compare = compareRes.data;
        agentsUsed.push(AGENT_NAMES.COMPARE);
      } else if (compareRes.error) {
        throw compareRes.error;
      }
    } else {
      // Step 1: Run Vision Agent (and if user explicitly chose food/ocr, run that primary specialist in parallel!)
      const runVisionFirst = !explicitAgents || explicitAgents.includes(AGENT_NAMES.VISION);
      const parallelPrimary =
        !explicitAgents && (mode === 'food' || mode === 'ocr')
          ? primaryAgents.filter((name) => name !== AGENT_NAMES.VISION)
          : [];

      const initialRuns = [];
      if (runVisionFirst) {
        initialRuns.push({ name: AGENT_NAMES.VISION, promise: this.agents[AGENT_NAMES.VISION].run(context, agentOptions) });
      }
      for (const agentName of parallelPrimary) {
        const agent = this.agents[agentName];
        if (agent) {
          initialRuns.push({ name: agentName, promise: agent.run(context, agentOptions) });
        }
      }

      const initialResults = await Promise.all(
        initialRuns.map(async ({ name, promise }) => ({ name, res: await promise }))
      );

      for (const { name, res } of initialResults) {
        logs.push(res.logEntry);
        if (res.data) {
          context.shared[name === AGENT_NAMES.VISION ? 'vision' : name] = res.data;
          agentsUsed.push(name);
        } else if (
          name === AGENT_NAMES.VISION &&
          (res.error?.code === 'AI_PROVIDER_NOT_CONFIGURED' ||
            res.error?.code === 'AI_PROVIDER_AUTH_ERROR')
        ) {
          throw res.error;
        }
      }

      const vision=context.shared.vision;
      if(jobId && vision?.title && vision.summary){
        eventBus.emitStage(jobId,{stage:EXECUTION_STAGES.PREPARING,message:'Checking details…',
          meta:{preview:{title:vision.title,summary:vision.summary,category:vision.category}}});
      }

      // Step 2: Determine controlled secondary agents (skip already-completed agents)
      const plannedAgents = explicitAgents
        ? explicitAgents.filter((name) => name !== AGENT_NAMES.VISION && name !== AGENT_NAMES.CHAT)
        : selectFollowUpAgents({
            visionData: context.shared.vision,
            prompt,
            mode,
            alreadyPlanned: primaryAgents,
          }).filter(
            (name) =>
              name !== AGENT_NAMES.VISION &&
              name !== AGENT_NAMES.CHAT &&
              !parallelPrimary.includes(name)
          );

      // Execute secondary agents in parallel (max 2 secondary agents per scan to cap RPM burst & latency)
      if (!explicitAgents && context.strategy.level === 'research' && !plannedAgents.includes(AGENT_NAMES.RESEARCH)) {
        plannedAgents.unshift(AGENT_NAMES.RESEARCH);
      }
      const boundedAgents = plannedAgents.slice(0, 2).filter((agentName) => {
        const agent = this.agents[agentName];
        return Boolean(agent) && !context.visitedAgents.has(agentName);
      });

      const secondaryResults = await Promise.all(
        boundedAgents.map(async (agentName) => ({
          agentName,
          res: await this.agents[agentName].run(context, agentOptions),
        }))
      );

      for (const { agentName, res } of secondaryResults) {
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
        const primaryError = initialResults.find((item) => item?.res?.error)?.res?.error;
        if (primaryError instanceof ApiError) {
          throw primaryError;
        }
        const detail = primaryError?.message ? ` (${primaryError.message})` : '';
        throw new ApiError(
          502,
          'ALL_AGENTS_FAILED',
          `Unable to analyze the image. All invoked AI agents failed or timed out.${detail}`
        );
      }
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
      mode,
      shared: context.shared,
      agentsUsed,
      sources: collectedSources,
      strategy: context.strategy,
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
      survey: context.shared.vision?.survey || context.shared.compare?.survey,
      reasoning: context.strategy.level,
      intent,
      logs,
    };
  }

  async runChat({
    onText, signal,
    userId,
    conversationId,
    scanContext = null,
    intelligence,
    history = [],
    message,
    image = null,
    aiProvider = null,
  }) {
    const route = routeRequest(message,'chat',intelligence,history);
    const context = {
      userId,
      conversationId,
      scanId: scanContext?.scanId || null,
      scanContext,
      history: route.history,
      onText,signal,
      strategy: route.strategy,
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
      output:res.data.output,sources:res.data.sources,
      learning:res.data.learning,
      reply: res.data.reply,
      survey: res.data.survey,
      reasoning: context.strategy.level,
      productQuery: res.data.productQuery,
      suggestedQuestions: unique(res.data.suggestedQuestions),
      logEntry: res.logEntry,
    };
  }

  #buildStructuredResponse({ scanId, mode = 'auto', shared, agentsUsed, sources, strategy }) {
    if (shared.compare) {
      const comp = shared.compare;
      return {
        success: true,
        scanId,
        category: SCAN_CATEGORIES.includes(comp.category) ? comp.category : 'product',
        title: comp.title || 'Item Comparison',
        output:comp.output,
        directAnswer: comp.directAnswer,
        summary: comp.summary || 'Side-by-side comparison complete.',
        details: (comp.details || []).filter((item) => item && item.label && item.value),
        agentsUsed,
        suggestedQuestions: unique(comp.suggestedQuestions),
        confidence: typeof comp.confidence === 'number' ? comp.confidence : null,
        sources,
        nutritionProfile: null,
        safetyPrecautions: [],
        practicalTips: comp.practicalTips || [],
        buyInfo: null,
        comparison: comp.comparison || null,
      };
    }

    const vision = shared.vision || {};
    const ocr = shared[AGENT_NAMES.OCR];
    const food = shared[AGENT_NAMES.FOOD];
    const knowledge = shared[AGENT_NAMES.KNOWLEDGE];
    const research = shared[AGENT_NAMES.RESEARCH];

    const category =
      mode === 'food' && food
        ? 'food'
        : SCAN_CATEGORIES.includes(vision.category)
        ? vision.category
        : 'general';
    const title = food?.dishName || vision.title || 'Visual Analysis';

    const summaryParts = [];
    if (vision.summary) {
      summaryParts.push(vision.summary);
    } else if (food?.summary) {
      summaryParts.push(food.summary);
    } else if (ocr?.summary) {
      summaryParts.push(ocr.summary);
    }
    if (knowledge?.explanation && !vision.summary) summaryParts.push(knowledge.explanation);
    if (research?.verifiedSummary && mode === 'product' && research.hasRetrievedSources) {
      summaryParts.push(research.verifiedSummary.replace(/[#*`>-]+/g, ' ').replace(/\s+/g, ' ').trim());
    }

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
    const suggestedQuestions = unique(questionPool).slice(0, 4);

    const nutritionProfile = food
      ? {
          caloriesValue:
            food.caloriesPer100g ||
            food.approximateNutrition?.caloriesRange?.match(/\d+(?:-\d+)?/)?.[0] ||
            '~',
          caloriesUnit: food.caloriesUnit || 'kcal/100 g',
          ingredients: food.estimatedIngredients || [],
          levels: food.nutritionLevels || [],
          highlights: food.highlights || [],
          healthTips: food.healthTips?.length ? food.healthTips : food.dietaryNotes || [],
        }
      : null;

    const safetyPrecautions = Array.isArray(vision.safetyPrecautions)
      ? vision.safetyPrecautions
      : [];

    const practicalTips = Array.isArray(vision.practicalTips) ? vision.practicalTips : [];
    const buyInfo = buildBuyInfo({ category, title, vision, sources });

    return {
      success: true,
      scanId,
      category,
      title,
      output:strategy?.level==='research'?undefined:vision.output,
      directAnswer: strategy?.level === 'research'
        ? (research?.hasRetrievedSources ? research.verifiedSummary : 'I could not verify this with current sources. Please share a source or a more specific question.')
        : vision.directAnswer,
      summary: summaryParts.filter(Boolean).join(' ').trim() || 'Visual analysis complete.',
      details: details.filter((item) => item && item.label && item.value),
      agentsUsed,
      suggestedQuestions,
      confidence: typeof vision.confidence === 'number' ? vision.confidence : null,
      sources,
      exercise:ocr?.exercise,
      autoTranslation: ocr?.autoTranslation,
      nutritionProfile,
      safetyPrecautions,
      practicalTips,
      buyInfo,
    };
  }
}

export const orchestrator = new AIOrchestrator();
