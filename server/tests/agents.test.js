import assert from 'node:assert/strict';
import test from 'node:test';
import { AGENT_NAMES } from '../src/config/constants.js';
import { ChatAgent } from '../src/agents/chatAgent.js';
import { FoodAgent } from '../src/agents/foodAgent.js';
import { KnowledgeAgent } from '../src/agents/knowledgeAgent.js';
import { OcrAgent } from '../src/agents/ocrAgent.js';
import { ResearchAgent } from '../src/agents/researchAgent.js';
import { VisionAgent } from '../src/agents/visionAgent.js';
import { classifyInitialIntent, selectFollowUpAgents } from '../src/orchestrator/intentClassifier.js';
import { AIOrchestrator } from '../src/orchestrator/orchestrator.js';
import { eventBus } from '../src/services/eventBus.service.js';
import {scanRelevance, usefulText} from '../../shared/scanRelevance.js';

test('actor questions skip background OCR and unwanted advice even if the model suggests both', async () => {
  const prompt = 'Who is this actor?';
  const {data} = await new VisionAgent().execute({prompt,mode:'auto'}, {
    generate: async () => ({parsedJson:{
      category:'person', title:'Actor on a poster', visibleTextPresent:true,
      practicalTips:['Focus on the eyes'], directAnswer:'Which film is this from?'
    }})
  });
  assert.equal(data.category,'person');
  assert.equal(data.directAnswer,'Which film is this from?');
  assert.deepEqual(data.practicalTips,[]);
  assert.ok(!selectFollowUpAgents({visionData:data,prompt}).includes(AGENT_NAMES.OCR));
  const saved = scanRelevance({category:'general',title:'Portrait of an actor'});
  assert.equal(saved.text,false);
  assert.equal(saved.tips,false);
});

test('scan cards distinguish incidental text from deliberate reading and advice requests', () => {
  assert.equal(usefulText(' n '),false);
  assert.equal(usefulText('No text detected.'),false);
  assert.equal(usefulText('こんにちは'),true);
  const read = scanRelevance({category:'person',prompt:'Translate the caption'});
  assert.ok(read.text && usefulText('山',read.explicitText));
  assert.ok(scanRelevance({scanMode:'ocr'}).text);
  assert.ok(scanRelevance({category:'person',prompt:'Give portrait lighting tips'}).tips);
  assert.ok(scanRelevance({category:'plant'}).tips);
  assert.equal(scanRelevance({category:'plant',prompt:'What species is it?'}).tips,false);
  assert.ok(scanRelevance({category:'document'}).text);
});

function createMockAIProvider(overrides = {}) {
  return {
    name: 'mock-provider',
    isConfigured: () => true,
    async generate({ systemInstruction }) {
      if (overrides.shouldFail) {
        throw new Error('Simulated provider error');
      }
      if (systemInstruction.includes('Vision Agent')) {
        return {
          text: '{}',
          parsedJson: {
            category: overrides.category || 'product',
            title: 'Mechanical Keyboard',
            summary: 'A compact wireless mechanical keyboard on a clean desk.',
            visibleTextPresent: overrides.visibleTextPresent ?? true,
            containsFood: overrides.containsFood ?? false,
            needsExternalSpecs: overrides.needsExternalSpecs ?? true,
            confidence: 0.94,
            details: [{ label: 'Layout', value: '75% ANSI', kind: 'visual' }],
            suggestedQuestions: ['What switches does it use?'],
          },
          usage: { inputTokens: 120, outputTokens: 80, estimatedCostUsd: 0.0001 },
          groundingSources: [],
        };
      }
      if (systemInstruction.includes('OCR')) {
        return {
          text: '{}',
          parsedJson: {
            hasText: true,
            extractedText: 'Keychron K2 Pro',
            documentType: 'label',
            structuredFields: [{ label: 'Model', value: 'K2 Pro', kind: 'ocr' }],
            summary: 'Brand and model label detected.',
          },
          usage: { inputTokens: 90, outputTokens: 40, estimatedCostUsd: 0.00005 },
          groundingSources: [],
        };
      }
      if (systemInstruction.includes('Food & Nutrition Agent')) {
        return {
          text: '{}',
          parsedJson: {
            dishName: 'Avocado Toast Bowl',
            estimatedIngredients: ['Sourdough bread', 'Avocado', 'Poached egg'],
            approximateNutrition: {
              caloriesRange: '~410-480 kcal (approximate)',
              proteinRange: '~16-20 g (approximate)',
              carbsRange: '~34-42 g (approximate)',
              fatRange: '~22-28 g (approximate)',
            },
            dietaryNotes: ['Vegetarian'],
            summary: 'Approximate visual estimate based on visible portion size.',
          },
          usage: { inputTokens: 100, outputTokens: 60, estimatedCostUsd: 0.00006 },
          groundingSources: [],
        };
      }
      if (systemInstruction.includes('Knowledge Agent')) {
        return {
          text: '{}',
          parsedJson: {
            explanation: 'Mechanical keyboards use individual spring switches under each keycap.',
            keyFacts: [{ label: 'Mechanism', value: 'Hot-swappable switches', kind: 'knowledge' }],
            suggestedQuestions: ['How long do mechanical switches last?'],
          },
          usage: { inputTokens: 80, outputTokens: 50, estimatedCostUsd: 0.00005 },
          groundingSources: [],
        };
      }
      if (systemInstruction.includes('External Research')) {
        return {
          text: 'Supports Bluetooth 5.1 and QMK/VIA firmware.',
          parsedJson: null,
          usage: { inputTokens: 95, outputTokens: 45, estimatedCostUsd: 0.00005 },
          groundingSources: [
            { title: 'Keychron Official Specs', url: 'https://www.keychron.com', origin: 'retrieved' },
          ],
        };
      }
      return {
        text: '{}',
        parsedJson: {
          reply: 'Yes, it connects wirelessly via Bluetooth or USB-C.',
          suggestedQuestions: ['How do I pair Bluetooth devices?'],
        },
        usage: { inputTokens: 60, outputTokens: 30, estimatedCostUsd: 0.00003 },
        groundingSources: [],
      };
    },
  };
}

test('intentClassifier routes explicitly without invoking every agent', () => {
  const ocr = classifyInitialIntent({ prompt: 'Extract text from this receipt' });
  assert.equal(ocr.intent, 'document_ocr');
  assert.deepEqual(ocr.primaryAgents, [AGENT_NAMES.VISION, AGENT_NAMES.OCR]);

  const food = classifyInitialIntent({ prompt: 'How many calories in this lunch?' });
  assert.equal(food.intent, 'food_nutrition');
  assert.deepEqual(food.primaryAgents, [AGENT_NAMES.VISION, AGENT_NAMES.FOOD]);

  const followUps = selectFollowUpAgents({
    visionData: { category: 'object', visibleTextPresent: false, containsFood: false, needsExternalSpecs: false },
    prompt: 'What is this?',
    mode: 'auto',
    alreadyPlanned: [AGENT_NAMES.VISION],
  });
  assert.ok(followUps.includes(AGENT_NAMES.KNOWLEDGE));
  assert.ok(!followUps.includes(AGENT_NAMES.FOOD));
  assert.ok(!followUps.includes(AGENT_NAMES.OCR));
});

test('all 6 specialized agents execute independently with mocked provider', async () => {
  const provider = createMockAIProvider();
  const baseContext = {
    scanId: 'scan-123',
    userId: 'user-123',
    image: { buffer: Buffer.from('fake-jpeg'), mimeType: 'image/jpeg' },
    prompt: 'Analyze',
    visitedAgents: new Set(),
    shared: {},
  };

  const vision = await new VisionAgent().run({ ...baseContext, visitedAgents: new Set() }, { aiProvider: provider });
  assert.equal(vision.data.title, 'Mechanical Keyboard');

  const ocr = await new OcrAgent().run({ ...baseContext, visitedAgents: new Set() }, { aiProvider: provider });
  assert.equal(ocr.data.extractedText, 'Keychron K2 Pro');

  const food = await new FoodAgent().run({ ...baseContext, visitedAgents: new Set() }, { aiProvider: provider });
  assert.match(food.data.approximateNutrition.caloriesRange, /approximate/i);

  const knowledge = await new KnowledgeAgent().run(
    { ...baseContext, visitedAgents: new Set(), shared: { vision: vision.data } },
    { aiProvider: provider }
  );
  assert.ok(knowledge.data.keyFacts.length > 0);

  const research = await new ResearchAgent().run(
    { ...baseContext, visitedAgents: new Set(), shared: { vision: vision.data } },
    { aiProvider: provider }
  );
  assert.equal(research.sources[0].origin, 'retrieved');

  const chat = await new ChatAgent().run(
    {
      ...baseContext,
      visitedAgents: new Set(),
      message: 'Does it support Bluetooth?',
      scanContext: { title: 'Mechanical Keyboard', category: 'product', summary: 'Desk keyboard', details: [] },
    },
    { aiProvider: provider }
  );
  assert.match(chat.data.reply, /Bluetooth/);
});

test('orchestrator emits real execution stages and returns validated structured JSON', async () => {
  const orchestrator = new AIOrchestrator();
  const provider = createMockAIProvider();
  const jobId = 'job-test-1';
  eventBus.createJob({ jobId, userId: 'user-1', scanId: 'scan-1' });

  const emittedStages = [];
  const unsubscribe = eventBus.subscribe(jobId, (evt) => {
    if (evt.type === 'stage') emittedStages.push(evt.payload.stage);
  });

  const { result, logs } = await orchestrator.analyzeImage({
    scanId: 'scan-1',
    userId: 'user-1',
    jobId,
    image: { buffer: Buffer.from('fake'), mimeType: 'image/png' },
    prompt: 'Identify specs and model text',
    aiProvider: provider,
  });

  unsubscribe();

  assert.equal(result.success, true);
  assert.equal(result.scanId, 'scan-1');
  assert.equal(result.category, 'product');
  assert.ok(result.agentsUsed.includes(AGENT_NAMES.VISION));
  assert.ok(result.agentsUsed.includes(AGENT_NAMES.OCR));
  assert.ok(result.agentsUsed.includes(AGENT_NAMES.RESEARCH));
  assert.ok(!result.agentsUsed.includes(AGENT_NAMES.FOOD));
  assert.ok(emittedStages.includes('Understanding image'));
  assert.ok(emittedStages.includes('Identifying objects'));
  assert.ok(emittedStages.includes('Preparing response'));
  assert.equal(logs.length, result.agentsUsed.length);
});

test('orchestrator prevents circular agent invocation', async () => {
  const agent = new VisionAgent();
  const visited = new Set([AGENT_NAMES.VISION]);
  await assert.rejects(
    () =>
      agent.run({
        scanId: 'scan-1',
        userId: 'user-1',
        visitedAgents: visited,
        shared: {},
      }),
    /Circular agent invocation prevented/
  );
});

test('agent does not retry timed-out Gemini requests', async () => {
  const timeoutError = new Error('Vision request timed out.');
  timeoutError.code = 'TIMEOUT_ERROR';
  let attempts = 0;
  const agent = new VisionAgent();

  const result = await agent.run(
    {
      scanId: 'scan-timeout',
      userId: 'user-timeout',
      image: { buffer: Buffer.from('fake'), mimeType: 'image/png' },
      prompt: '',
      visitedAgents: new Set(),
      shared: {},
    },
    {
      aiProvider: {
        async generate() {
          attempts += 1;
          throw timeoutError;
        },
      },
    }
  );

  assert.equal(attempts, 1);
  assert.equal(result.error, timeoutError);
});
