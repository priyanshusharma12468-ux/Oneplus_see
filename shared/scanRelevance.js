import { scanIntent } from './recommendations.js';

// Shared by new scans and the viewer (including scans saved before person detection).
export function scanRelevance(scan) {
  const prompt = (scan.prompt || '').trim();
  const category = scan.category || 'general';
  const [intent] = scanIntent(prompt);
  const person = category === 'person' || (
    ['general', 'object', 'portrait'].includes(category) &&
    /\b(actor|actress|celebrity|person|portrait|selfie|man|woman|singer|who is (this|he|she))\b|अभिनेता|अभिनेत्री|एक्टर/i.test(prompt + ' ' + (scan.title || ''))
  );
  const explicitText = scan.scanMode === 'ocr' || scan.intent === 'document_ocr' ||
    Boolean(scan.translationMeta) || intent === 'Translation' ||
    /\b(read|ocr|transcribe|text|caption|subtitles?|written|translate|what does .+ say)\b|अनुवाद|लिखा|पढ़/i.test(prompt);
  const document = ['document', 'text', 'code'].includes(category);
  const advice = ['Instructions', 'Troubleshooting', 'Personal advice', 'Buying advice'].includes(intent) ||
    /\b(tips?|advice|care|maintain|improve|photography|lighting)\b/i.test(prompt);
  const tips = Boolean(scan.comparison) || advice || (!prompt && !person && !document);
  const text = explicitText || (!person && (document || !prompt));
  return { person, explicitText, text, tips };
}

export function usefulText(value, explicit = false) {
  if (typeof value !== 'string' || !value.trim()) return false;
  if (explicit) return true;
  if (/^(?:n\/?a|none|null|unknown|unreadable|no (?:visible |readable )?text(?: detected)?)\.?$/i.test(value.trim())) return false;
  return (value.match(/[\p{L}\p{N}]/gu) || []).length >= 2;
}
