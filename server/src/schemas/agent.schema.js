import {outputEnvelope} from '../../../shared/output.js';
import { z } from 'zod';
import { AGENT_NAMES, SCAN_CATEGORIES } from '../config/constants.js';

export const runAgentsSchema = z.object({
  scanId: z.string().uuid('Invalid scan ID.').optional(),
  prompt: z.string().trim().max(2000).optional().default(''),
  agents: z
    .array(
      z.enum([
        AGENT_NAMES.VISION,
        AGENT_NAMES.OCR,
        AGENT_NAMES.FOOD,
        AGENT_NAMES.KNOWLEDGE,
        AGENT_NAMES.RESEARCH,
        AGENT_NAMES.CHAT,
      ])
    )
    .min(1)
    .max(5)
    .optional(),
});

export const agentStatusQuerySchema = z.object({
  jobId: z.string().trim().max(100).optional(),
  scanId: z.string().uuid().optional(),
});

export const structuredAnalysisSchema = z.object({
  success: z.literal(true),
  scanId: z.string().min(1),
  category: z.enum(SCAN_CATEGORIES),
  title: z.string().min(1),
  summary: z.string().min(1),
  directAnswer: z.string().optional(),
  output:outputEnvelope.optional().catch(undefined),
  details: z.array(
    z.object({
      label: z.string().min(1),
      value: z.string().min(1),
      kind: z.string().optional(),
      isEstimate: z.boolean().optional(),
    })
  ),
  agentsUsed: z.array(z.string()),
  suggestedQuestions: z.array(z.string()),
  confidence: z.number().min(0).max(1).nullable(),
  sources: z.array(
    z.object({
      title: z.string(),
      url: z.string().url().optional(),
      origin: z.enum(['retrieved', 'model']).default('model'),
      support:z.array(z.string()).optional().catch(undefined),
    })
  ),
  exercise:z.object({question:z.string(),answer:z.string()}).optional(),
  autoTranslation: z.object({targetLanguage:z.string(), translated:z.string(),meaning:z.string().max(480).optional()}).optional(),
  nutritionProfile: z
    .object({
      caloriesValue: z.string().optional(),
      caloriesUnit: z.string().optional(),
      ingredients: z.array(z.string()).optional(),
      levels: z
        .array(
          z.object({
            name: z.string(),
            level: z.enum(['None', 'Low', 'Moderate', 'High']),
            segments: z.number().int().min(0).max(5),
            iconKey: z.string().optional(),
            estimate: z.string().optional(),
          })
        )
        .optional(),
      highlights: z
        .array(
          z.object({
            badge: z.string(),
            title: z.string(),
            description: z.string(),
          })
        )
        .optional(),
      healthTips: z.array(z.string()).optional(),
    })
    .nullable()
    .optional(),
  safetyPrecautions: z
    .array(
      z.object({
        title: z.string(),
        description: z.string(),
      })
    )
    .optional(),
  practicalTips: z.array(z.string()).optional(),
  buyInfo: z
    .object({
      availableOnline: z.boolean(),
      productName: z.string(),
      searchQuery: z.string(),
      estimatedPrice: z.string().nullable().optional(),
      links: z.array(
        z.object({
          store: z.string(),
          label: z.string(),
          url: z.string().url(),
          kind: z.enum(['direct', 'search']).default('search'),
        })
      ),
    })
    .nullable()
    .optional(),
  comparison: z
    .object({
      comparisonType: z.string().optional(),
      winnerSide: z.enum(['A', 'B', 'tie']).optional(),
      winnerName: z.string().optional(),
      verdict: z.string().optional(),
      itemA: z.object({
        name: z.string(),
        subtitle: z.string().optional(),
        score: z.string().optional(),
        pros: z.array(z.string()),
        cons: z.array(z.string()),
        bestFor: z.string().optional(),
      }),
      itemB: z.object({
        name: z.string(),
        subtitle: z.string().optional(),
        score: z.string().optional(),
        pros: z.array(z.string()),
        cons: z.array(z.string()),
        bestFor: z.string().optional(),
      }),
      metrics: z
        .array(
          z.object({
            feature: z.string(),
            itemA: z.string(),
            itemB: z.string(),
            winner: z.enum(['A', 'B', 'tie']).optional(),
          })
        )
        .optional(),
    })
    .nullable()
    .optional(),
});
