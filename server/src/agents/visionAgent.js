import { AGENT_NAMES, EXECUTION_STAGES, SCAN_CATEGORIES } from '../config/constants.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are OSee AI's Vision Agent.
Analyze the provided image accurately and conservatively. Do not invent brand names, model numbers, or specifications that are not clearly visible.
Return valid JSON matching this schema:
{
  "category": "object | document | food | product | landmark | plant | animal | general",
  "title": "Short clear subject title",
  "summary": "2-3 sentence factual description of what is visible in the image",
  "visibleTextPresent": boolean,
  "containsFood": boolean,
  "needsExternalSpecs": boolean,
  "confidence": number between 0 and 1,
  "details": [
    { "label": "string", "value": "string", "kind": "visual" }
  ],
  "suggestedQuestions": ["3 concise, helpful follow-up questions"]
}`;

export class VisionAgent extends BaseAgent {
  constructor() {
    super({
      name: AGENT_NAMES.VISION,
      stage: EXECUTION_STAGES.IDENTIFYING,
    });
  }

  async execute(context, aiProvider) {
    const promptText = context.prompt
      ? `User request: "${context.prompt}". Inspect the image and return JSON.`
      : 'Identify the primary subject, scene context, visible attributes, and whether text or food is prominent. Return JSON.';

    const response = await aiProvider.generate({
      model: this.model,
      systemInstruction: SYSTEM_INSTRUCTION,
      prompt: promptText,
      image: context.image,
      responseMimeType: 'application/json',
      temperature: 0.2,
    });

    const parsed = response.parsedJson || {};
    const category = SCAN_CATEGORIES.includes(parsed.category) ? parsed.category : 'general';

    return {
      data: {
        category,
        title: parsed.title || 'Visual Subject',
        summary: parsed.summary || response.text || 'Visual analysis completed.',
        visibleTextPresent: Boolean(parsed.visibleTextPresent),
        containsFood: Boolean(parsed.containsFood) || category === 'food',
        needsExternalSpecs: Boolean(parsed.needsExternalSpecs) || category === 'product',
        confidence:
          typeof parsed.confidence === 'number'
            ? Math.max(0, Math.min(1, parsed.confidence))
            : null,
        details: Array.isArray(parsed.details) ? parsed.details : [],
        suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
          ? parsed.suggestedQuestions.slice(0, 4)
          : [],
      },
      usage: response.usage,
    };
  }
}
