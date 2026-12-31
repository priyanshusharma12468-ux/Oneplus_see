import { AGENT_NAMES } from '../config/constants.js';

const OCR_KEYWORDS = /\b(text|read|ocr|document|receipt|invoice|label|translate|sign|menu|page|scan text|ingredients list)\b/i;
const FOOD_KEYWORDS = /\b(food|meal|dish|calorie|calories|nutrition|protein|carbs|diet|eat|recipe|drink|breakfast|lunch|dinner|snack)\b/i;
const RESEARCH_KEYWORDS = /\b(spec|specs|specification|price|compare|release|verify|fact|model number|review|source|brand)\b/i;

/**
 * Deterministic intent & routing rules before invoking downstream specialized agents.
 */
export function classifyInitialIntent({ prompt = '', mode = 'auto' } = {}) {
  if (mode === 'ocr') {
    return {
      intent: 'document_ocr',
      primaryAgents: [AGENT_NAMES.VISION, AGENT_NAMES.OCR],
    };
  }
  if (mode === 'food') {
    return {
      intent: 'food_nutrition',
      primaryAgents: [AGENT_NAMES.VISION, AGENT_NAMES.FOOD],
    };
  }
  if (mode === 'product') {
    return {
      intent: 'product_research',
      primaryAgents: [AGENT_NAMES.VISION, AGENT_NAMES.RESEARCH],
    };
  }

  if (OCR_KEYWORDS.test(prompt)) {
    return {
      intent: 'document_ocr',
      primaryAgents: [AGENT_NAMES.VISION, AGENT_NAMES.OCR],
    };
  }
  if (FOOD_KEYWORDS.test(prompt)) {
    return {
      intent: 'food_nutrition',
      primaryAgents: [AGENT_NAMES.VISION, AGENT_NAMES.FOOD],
    };
  }
  if (RESEARCH_KEYWORDS.test(prompt)) {
    return {
      intent: 'product_research',
      primaryAgents: [AGENT_NAMES.VISION, AGENT_NAMES.RESEARCH],
    };
  }

  return {
    intent: 'general_visual',
    primaryAgents: [AGENT_NAMES.VISION],
  };
}

/**
 * Controlled post-vision routing: selects only the relevant secondary agents
 * based on Vision findings and explicit user prompt. Avoids calling every agent.
 */
export function selectFollowUpAgents({ visionData, prompt = '', mode = 'auto', alreadyPlanned = [] }) {
  const selected = new Set(alreadyPlanned);

  if (visionData) {
    // Explicit "Object encyclopedia" mode stays fast and crisp (VisionAgent alone unless user asked for text/specs)
    if (mode === 'vision') {
      if (OCR_KEYWORDS.test(prompt)) selected.add(AGENT_NAMES.OCR);
      if (RESEARCH_KEYWORDS.test(prompt)) selected.add(AGENT_NAMES.RESEARCH);
      return Array.from(selected);
    }

    if (visionData.visibleTextPresent || visionData.category === 'document') {
      selected.add(AGENT_NAMES.OCR);
    }
    if (visionData.containsFood || visionData.category === 'food') {
      selected.add(AGENT_NAMES.FOOD);
    }
    if (
      visionData.needsExternalSpecs ||
      visionData.category === 'product' ||
      RESEARCH_KEYWORDS.test(prompt)
    ) {
      selected.add(AGENT_NAMES.RESEARCH);
    }
    if (
      mode === 'auto' &&
      !visionData.directAnswer?.trim() &&
      !selected.has(AGENT_NAMES.FOOD) &&
      (!Array.isArray(visionData.details) || visionData.details.length < 3) &&
      [
        'object',
        'landmark',
        'plant',
        'animal',
        'medicine',
        'electronics',
        'book',
        'fashion',
        'vehicle',
        'general',
      ].includes(visionData.category)
    ) {
      selected.add(AGENT_NAMES.KNOWLEDGE);
    }
  }

  return Array.from(selected);
}
