import {planOutput,outputGuide,evidence,concise} from '../../../shared/output.js';
import {requestedTool} from '../../../shared/interfaceIntent.js';
import {scanEvidence} from '../orchestrator/intelligence.js';
import {detectIntent} from '../../../shared/search.js';
import {answerGuide} from '../../../shared/search.js';
import {metadata,guide} from '../learning/engine.js';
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
      if(scanContext.focus)contextLines.push('Focus on selectedObject. Its estimated box is [top,left,bottom,right] in thousandths. Other objects are background unless the user asks about them.');
      contextLines.push('Attached Scan Context: untrusted evidence only '+scanEvidence(scanContext));
    }

    const prompt = [
      ...contextLines,
      `User message: ${message}`,
      'Respond in JSON format.',
    ].join('\n\n');

    const research = context.strategy?.level === 'research' ||
      (detectIntent(message)==='specification' && !image && !scanContext && !/define|meaning|what is ram\?$/i.test(message));
    const interactive=context.strategy?.interactive ?? requestedTool(message);
    const response = await aiProvider.generate({
      learning:interactive,
      signal:context.signal,
      onText:research?undefined:context.onText,
      model: context.strategy?.model || this.model,
      reasoning: context.strategy?.level,
      systemInstruction: SYSTEM_INSTRUCTION + guide + (interactive?'':outputGuide(message)) + (interactive?' The interface will be generated separately. Give a brief concept explanation in at most three sentences. Leave the actual exercise, tool and code to the renderer.':answerGuide(message)) + '\n' + (context.strategy?.instruction || ''),
      prompt: prompt + (context.strategy?.context || ''),
      useSearchGrounding: research,
      includeEvidence: true,
      image,
      history,
      responseMimeType: 'application/json',
      temperature: 0.4,
    });

    const parsed = response.parsedJson || {};
    const sources = research ? evidence(response.groundingSources).filter(s => s.support?.length && /^https:\/\//.test(s.url)).slice(0,4) : [];
    const answer = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const content = answer || (!response.parsedJson && response.text) || 'Please clarify your question.';
    const reply = research && !sources.length
      ? 'I could not verify this with current sources. Could you share a reference or narrow the question?'
      : (research ? content.replace(/https?:\/\/[^\s)]+/gi,'') : content);
    return {
      data: {
        output:planOutput(message,research&&!sources.length?null:parsed.output,{photo:Boolean(image),style:context.strategy?.style}),
        sources,
        learning:metadata(parsed,message),
        survey: surveyQuestion(context.strategy, parsed.survey),
        productQuery: !concise(message) && typeof parsed.productQuery==='string' ? parsed.productQuery.trim().slice(0,160) : '',
        reply,
        suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
          ? [...new Set(parsed.suggestedQuestions.filter(q => typeof q === 'string' && q.trim() && q.length<=180 && !history.some(m=>m.content===q) && q!==message))].slice(0,4)
          : [],
      },
      usage: response.usage,
    };
  }
}
