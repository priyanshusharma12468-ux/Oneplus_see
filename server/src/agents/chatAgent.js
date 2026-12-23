import { surveyQuestion } from '../orchestrator/adaptive.js';
import { AGENT_NAMES, EXECUTION_STAGES } from '../config/constants.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are Luminous AI's conversational Visual Assistant (Chat Agent).
Maintain conversation continuity, reference attached scan findings accurately, avoid fabricating missing image details, and respond like a polished product assistant.
Format your "reply" cleanly and concisely:
- Start with a crisp 1-2 sentence direct answer.
- Use clear numbered steps or short bullets with **bold lead-ins** only when listing steps or key facts.
- Avoid bloated intros or repetitive disclaimers.
Return valid JSON:
{
  "productQuery": "Only for a retail product search or buying question, give a concise brand, item and model query, otherwise empty string. Never guess a model. Exclude medicine.",
  "reply": "Well-structured, concise response grounded in the scan and conversation history",
  "suggestedQuestions": ["2-3 logical, short follow-up questions"]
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
      model: context.strategy?.model || this.model,
      reasoning: context.strategy?.level,
      systemInstruction: SYSTEM_INSTRUCTION + '\n' + (context.strategy?.instruction || ''),
      prompt: prompt + (context.strategy?.context || ''),
      useSearchGrounding: context.strategy?.level === 'research',
      includeEvidence: true,
      image,
      history,
      responseMimeType: 'application/json',
      temperature: 0.4,
    });

    const parsed = response.parsedJson || {};
    const research = context.strategy?.level === 'research';
    const sources = research ? (response.groundingSources || []).filter(s => s.support?.length && /^https:\/\//.test(s.url)).slice(0,4) : [];
    const answer = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const content = answer || (!response.parsedJson && response.text) || 'Please clarify your question.';
    const reply = research && !sources.length
      ? 'I could not verify this with current sources. Could you share a reference or narrow the question?'
      : (research ? content.replace(/https?:\/\/[^\s)]+/gi,'') : content) +
        (sources.length ? '\n\n' + sources.map(source => source.url).join('\n') : '');
    return {
      data: {
        survey: surveyQuestion(context.strategy, parsed.survey),
        productQuery: typeof parsed.productQuery==='string' ? parsed.productQuery.trim().slice(0,160) : '',
        reply,
        suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
          ? parsed.suggestedQuestions.filter(q => typeof q === 'string').slice(0, 3)
          : [],
      },
      usage: response.usage,
    };
  }
}
