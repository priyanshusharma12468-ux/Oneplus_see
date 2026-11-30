import { AGENT_NAMES, EXECUTION_STAGES } from '../config/constants.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are OSee AI's conversational Visual Assistant (Chat Agent).
Maintain conversation continuity, reference attached scan findings accurately, avoid fabricating missing image details, and ask a brief clarifying question when the user's intent is ambiguous.
Return valid JSON:
{
  "reply": "Helpful, concise, natural response grounded in the scan and conversation history",
  "suggestedQuestions": ["2-3 logical follow-up questions"]
}`;

export class ChatAgent extends BaseAgent {
  constructor() {
    super({
      name: AGENT_NAMES.CHAT,
      stage: EXECUTION_STAGES.PREPARING,
    });
  }

  async execute(context, aiProvider) {
    const { message, history = [], scanContext = null, image = null } = context;

    const contextLines = [];
    if (scanContext) {
      contextLines.push(
        `Attached Scan Context: Title="${scanContext.title}", Category="${scanContext.category}", Summary="${scanContext.summary}"`
      );
      if (Array.isArray(scanContext.details) && scanContext.details.length) {
        contextLines.push(
          `Details: ${scanContext.details.map((d) => `${d.label}: ${d.value}`).join('; ')}`
        );
      }
    }

    const prompt = [
      ...contextLines,
      `User message: ${message}`,
      'Respond in JSON format.',
    ].join('\n\n');

    const response = await aiProvider.generate({
      model: this.model,
      systemInstruction: SYSTEM_INSTRUCTION,
      prompt,
      image,
      history,
      responseMimeType: 'application/json',
      temperature: 0.4,
    });

    const parsed = response.parsedJson || {};
    return {
      data: {
        reply: parsed.reply || response.text || 'I could not generate a response right now.',
        suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
          ? parsed.suggestedQuestions.slice(0, 3)
          : [],
      },
      usage: response.usage,
    };
  }
}
