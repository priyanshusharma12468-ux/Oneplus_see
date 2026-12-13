import { AGENT_NAMES, EXECUTION_STAGES } from '../config/constants.js';
import { BaseAgent } from './baseAgent.js';

const SYSTEM_INSTRUCTION = `You are Luminous AI's Food & Nutrition Agent.
Identify visible foods, likely ingredients, dietary flags, and rough approximate nutritional estimates.
CRITICAL RULE: Always clearly label all nutritional values and ingredient guesses as approximate visual estimates — never present them as lab-measured facts.
Return valid JSON:
{
  "dishName": "Short dish name e.g. 'Mixed Fruit Platter'",
  "estimatedIngredients": ["short 1-2 word ingredient tags e.g. 'banana', 'guava', 'citrus'"],
  "caloriesPer100g": "e.g. '65'",
  "caloriesUnit": "kcal/100 g",
  "approximateNutrition": {
    "caloriesRange": "e.g. ~65 kcal/100 g (approximate)",
    "proteinRange": "e.g. ~1-2 g (approximate)",
    "carbsRange": "e.g. ~15-20 g (approximate)",
    "fatRange": "e.g. ~0-1 g (approximate)"
  },
  "nutritionLevels": [
    { "name": "Carbohydrate", "level": "None | Low | Moderate | High", "segments": 3, "iconKey": "carb", "estimate": "~15 g" },
    { "name": "Protein", "level": "None | Low | Moderate | High", "segments": 0, "iconKey": "protein", "estimate": "~1 g" },
    { "name": "Fat", "level": "None | Low | Moderate | High", "segments": 0, "iconKey": "fat", "estimate": "~0 g" },
    { "name": "Dietary fiber", "level": "None | Low | Moderate | High", "segments": 3, "iconKey": "fiber", "estimate": "~4 g" }
  ],
  "highlights": [
    { "badge": "Dietary fiber", "title": "Dietary Fiber", "description": "Short 1-2 sentence highlight about a notable nutrient in the visible dish." }
  ],
  "healthTips": ["1-2 concise practical tips noting these are approximate estimates"],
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
      systemInstruction: SYSTEM_INSTRUCTION + (context.guidance || ''),
      prompt,
      image: context.image,
      responseMimeType: 'application/json',
      temperature: 0.2,
    });

    const parsed = response.parsedJson || {};
    const nutrition = parsed.approximateNutrition || {};
    const validLevels = new Set(['None', 'Low', 'Moderate', 'High']);
    const defaultSegments = { None: 0, Low: 1, Moderate: 3, High: 5 };

    const normalizedLevels = Array.isArray(parsed.nutritionLevels)
      ? parsed.nutritionLevels
          .filter((item) => item && item.name)
          .map((item) => {
            const level = validLevels.has(item.level) ? item.level : 'Moderate';
            const segments =
              typeof item.segments === 'number'
                ? Math.max(0, Math.min(5, Math.round(item.segments)))
                : defaultSegments[level];
            return {
              name: item.name,
              level,
              segments,
              iconKey: item.iconKey || 'carb',
              estimate: item.estimate || undefined,
            };
          })
      : [];

    return {
      data: {
        dishName: parsed.dishName || context.shared.vision?.title || 'Identified Food',
        estimatedIngredients: Array.isArray(parsed.estimatedIngredients)
          ? parsed.estimatedIngredients
          : [],
        caloriesPer100g: parsed.caloriesPer100g ? String(parsed.caloriesPer100g) : null,
        caloriesUnit: parsed.caloriesUnit || 'kcal/100 g',
        approximateNutrition: {
          caloriesRange: nutrition.caloriesRange || 'Approximate estimate unavailable',
          proteinRange: nutrition.proteinRange || 'Approximate estimate unavailable',
          carbsRange: nutrition.carbsRange || 'Approximate estimate unavailable',
          fatRange: nutrition.fatRange || 'Approximate estimate unavailable',
        },
        nutritionLevels: normalizedLevels,
        highlights: Array.isArray(parsed.highlights)
          ? parsed.highlights.filter((h) => h && h.title && h.description)
          : [],
        healthTips: Array.isArray(parsed.healthTips) ? parsed.healthTips.filter(Boolean) : [],
        dietaryNotes: Array.isArray(parsed.dietaryNotes) ? parsed.dietaryNotes : [],
        summary:
          parsed.summary ||
          'Nutritional values and ingredients are approximate visual estimates and may vary by preparation.',
      },
      usage: response.usage,
    };
  }
}
