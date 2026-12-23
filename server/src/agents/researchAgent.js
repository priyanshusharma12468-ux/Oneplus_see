import { AGENT_NAMES, EXECUTION_STAGES } from '../config/constants.js';
import { config } from '../config/env.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are Luminous AI's External Research & Verification Agent.
Retrieve and verify factual specifications, background, or claims about the identified product, landmark, or topic.
Strictly distinguish retrieved external facts from model-generated reasoning. Never invent URLs or citations.
Respond in 2-3 concise plain sentences (no markdown headings or bullet walls).`;

let retryGroundingAfter = 0;

export class ResearchAgent extends BaseAgent {
  constructor() {
    super({
      name: AGENT_NAMES.RESEARCH,
      stage: EXECUTION_STAGES.KNOWLEDGE,
      model: config.GEMINI_MODEL_FAST,
    });
  }

  async execute(context, aiProvider) {
    const subject = context.shared.vision?.title || context.prompt || 'identified object';
    const summary = context.shared.vision?.summary || '';
    const ocrText = context.shared.ocr?.extractedText || '';

    const prompt = [
      `Verify specifications or factual context for: ${subject}.`,
      summary ? `Visual description: ${summary}` : '',
      ocrText ? `Visible label/text: ${ocrText.slice(0, 400)}` : '',
      context.prompt ? `Specific user query: ${context.prompt}` : '',
      'Summarize only verifiable facts and clearly note anything uncertain.',
    ]
      .filter(Boolean)
      .join('\n');

    let response;
    if (Date.now() >= retryGroundingAfter) {
      try {
        response = await aiProvider.generate({
          model: this.model,
          systemInstruction: SYSTEM_INSTRUCTION,
          prompt,
          useSearchGrounding: true,
          includeEvidence:true,
          temperature: 0.1,
        });
      } catch (err) {
        if (err?.status === 429 || /429|quota/i.test(err?.message || '')) {
          retryGroundingAfter = Date.now() + 60000;
        }
        response = null;
      }
    }

    if (!response) {
      response = await aiProvider.generate({
        model: this.model,
        systemInstruction: `${SYSTEM_INSTRUCTION} Note: External web search is unavailable; mark output as model-generated rather than externally retrieved.`,
        prompt,
        useSearchGrounding: false,
        responseMimeType: 'text/plain',
        temperature: 0.1,
      });
    }

    const groundingSources = Array.isArray(response.groundingSources)
      ? response.groundingSources.filter(source => /^https:\/\//.test(source.url))
      : [];

    const hasRetrievedSources = groundingSources.length > 0;
    const sources = hasRetrievedSources
      ? groundingSources
      : [
          {
            title: 'Model-generated context (no live external web citations returned)',
            origin: 'model',
          },
        ];

    return {
      data: {
        verifiedSummary: response.text || '',
        hasRetrievedSources,
      },
      sources,
      usage: response.usage,
    };
  }
}
