import { AGENT_NAMES, EXECUTION_STAGES } from '../config/constants.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are Luminous AI's OCR & Document Extraction Agent.
Extract visible text faithfully without fabricating obscured words. If text is partially illegible, note that clearly.
Return valid JSON:
{
  "hasText": boolean,
  "extractedText": "verbatim or structured visible text",
  "documentType": "receipt | label | sign | page | note | screen | none",
  "structuredFields": [
    { "label": "Field Name", "value": "Extracted Value", "kind": "ocr" }
  ],
  "summary": "Brief summary of the document or extracted text"
}`;

export class OcrAgent extends BaseAgent {
  constructor() {
    super({
      name: AGENT_NAMES.OCR,
      stage: EXECUTION_STAGES.EXTRACTING,
    });
  }

  async execute(context, aiProvider) {
    const visionTitle = context.shared.vision?.title;
    const prompt = [
      context.prompt ? `User focus: "${context.prompt}".` : '',
      visionTitle ? `Vision context: ${visionTitle}.` : '',
      'Extract all readable text and structured fields from the image as JSON.',
    ]
      .filter(Boolean)
      .join(' ');

    const response = await aiProvider.generate({
      model: this.model,
      systemInstruction: SYSTEM_INSTRUCTION,
      prompt,
      image: context.image,
      responseMimeType: 'application/json',
      temperature: 0.1,
    });

    const parsed = response.parsedJson || {};
    return {
      data: {
        hasText: Boolean(parsed.hasText || parsed.extractedText),
        extractedText: parsed.extractedText || '',
        documentType: parsed.documentType || 'none',
        structuredFields: Array.isArray(parsed.structuredFields) ? parsed.structuredFields : [],
        summary: parsed.summary || '',
      },
      usage: response.usage,
    };
  }
}
