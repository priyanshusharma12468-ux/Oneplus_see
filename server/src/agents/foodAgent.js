import { AGENT_NAMES, EXECUTION_STAGES } from '../config/constants.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are OSee AI's Food & Nutrition Agent.
Identify visible foods, likely ingredients, dietary flags (e.g., vegetarian, dairy, gluten-containing if visible), and rough approximate nutritional ranges.
CRITICAL RULE: Always clearly label all nutritional values and ingredient guesses as approximate visual estimates — never present them as lab-measured facts.
Return valid JSON:
{
  "dishName": "string",
  "estimatedIngredients": ["string"],
  "approximateNutrition": {
    "caloriesRange": "e.g. ~380-460 kcal (approximate)",
    "proteinRange": "e.g. ~18-24 g (approximate)",
    "carbsRange": "e.g. ~40-50 g (approximate)",
    "fatRange": "e.g. ~12-18 g (approximate)"
  },
  "dietaryNotes": ["string"],
  "summary": "Brief explanation noting that values are approximate visual estimates"
}`;

export class FoodAgent extends BaseAgent {
  constructor() {
    super({
      name: AGENT_NAMES.FOOD,
      stage: EXECUTION_STAGES.EXTRACTING,
    });
  }

  async execute(context, aiProvider) {
    const prompt = [
      context.prompt ? `User question: "${context.prompt}".` : '',
      'Analyze the food visible in this image. Clearly mark all nutritional figures as approximate visual estimates. Return JSON.',
    ]
      .filter(Boolean)
      .join(' ');

    const response = await aiProvider.generate({
      model: this.model,
      systemInstruction: SYSTEM_INSTRUCTION,
      prompt,
      image: context.image,
      responseMimeType: 'application/json',
      temperature: 0.2,
    });

    const parsed = response.parsedJson || {};
    const nutrition = parsed.approximateNutrition || {};

    return {
      data: {
        dishName: parsed.dishName || context.shared.vision?.title || 'Identified Food',
        estimatedIngredients: Array.isArray(parsed.estimatedIngredients)
          ? parsed.estimatedIngredients
          : [],
        approximateNutrition: {
          caloriesRange: nutrition.caloriesRange || 'Approximate estimate unavailable',
          proteinRange: nutrition.proteinRange || 'Approximate estimate unavailable',
          carbsRange: nutrition.carbsRange || 'Approximate estimate unavailable',
          fatRange: nutrition.fatRange || 'Approximate estimate unavailable',
        },
        dietaryNotes: Array.isArray(parsed.dietaryNotes) ? parsed.dietaryNotes : [],
        summary:
          parsed.summary ||
          'Nutritional values and ingredients are approximate visual estimates and may vary by preparation.',
      },
      usage: response.usage,
    };
  }
}
