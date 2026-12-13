import { AGENT_NAMES, EXECUTION_STAGES } from '../config/constants.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are Luminous AI's Knowledge Agent.
Provide clear, educational context explaining what the identified subject is, how it works, practical tips, or care/usage guidance based on the visual context.
Do not invent unverifiable serial numbers or proprietary specifications.
Return valid JSON:
{
  "explanation": "Concise educational explanation (2-4 sentences)",
  "keyFacts": [
    { "label": "Topic", "value": "Educational fact", "kind": "knowledge" }
  ],
  "suggestedQuestions": ["2-3 thoughtful follow-up questions"]
}`;

export class KnowledgeAgent extends BaseAgent {
  constructor() {
    super({
      name: AGENT_NAMES.KNOWLEDGE,
      stage: EXECUTION_STAGES.KNOWLEDGE,
    });
  }

  async execute(context, aiProvider) {
    const vision = context.shared.vision;
    const ocr = context.shared.ocr;

    const prompt = [
      `Identified subject: ${vision?.title || 'Unknown subject'} (category: ${vision?.category || 'general'}).`,
      vision?.summary ? `Visual summary: ${vision.summary}` : '',
      ocr?.extractedText ? `Visible text: ${ocr.extractedText.slice(0, 600)}` : '',
      context.prompt ? `User question: "${context.prompt}"` : '',
      'Provide helpful educational context and follow-up questions as JSON.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await aiProvider.generate({
      model: this.model,
      systemInstruction: SYSTEM_INSTRUCTION + (context.guidance || ''),
      prompt,
      responseMimeType: 'application/json',
      temperature: 0.3,
    });

    const parsed = response.parsedJson || {};
    return {
      data: {
        explanation: parsed.explanation || '',
        keyFacts: Array.isArray(parsed.keyFacts) ? parsed.keyFacts : [],
        suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
          ? parsed.suggestedQuestions.slice(0, 3)
          : [],
      },
      usage: response.usage,
    };
  }
}
