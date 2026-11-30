/**
 * Clearly marked reference samples used ONLY for inspecting UI states when no backend
 * session is connected and the user opts to preview sample layouts.
 * Never used to impersonate real AI analysis of a user's uploaded image.
 */
export const SAMPLE_LIBRARY_PREVIEWS = [
  {
    id: 'sample-scan-desk',
    scanId: 'sample-scan-desk',
    isSample: true,
    category: 'product',
    title: 'Sample Preview: Wireless Studio Headphones',
    summary:
      'Sample layout preview (mock reference data, not a live AI call). Shows how product identification, specifications, and follow-up suggestions appear once connected.',
    confidence: 0.92,
    createdAt: '2026-11-26T10:15:00Z',
    imageUrl: null,
    agentsUsed: ['vision-agent', 'research-agent'],
    details: [
      { label: 'Category', value: 'Over-ear wireless headphones', kind: 'visual' },
      { label: 'Connectivity', value: 'Bluetooth 5.3 / USB-C audio', kind: 'research' },
      { label: 'Note', value: 'Sample preview data for UI inspection', kind: 'system' },
    ],
    suggestedQuestions: [
      'Compare battery life against similar models',
      'What audio codecs are supported?',
    ],
    sources: [
      {
        title: 'Sample reference placeholder (connect Gemini Research Agent for live citations)',
        origin: 'model',
      },
    ],
  },
  {
    id: 'sample-scan-receipt',
    scanId: 'sample-scan-receipt',
    isSample: true,
    category: 'document',
    title: 'Sample Preview: Coffee Roastery Receipt',
    summary:
      'Sample layout preview demonstrating OCR text extraction and structured receipt fields.',
    confidence: 0.96,
    createdAt: '2026-11-25T16:40:00Z',
    imageUrl: null,
    agentsUsed: ['vision-agent', 'ocr-agent'],
    details: [
      { label: 'Document Type', value: 'Retail Receipt (Sample)', kind: 'ocr' },
      { label: 'Extracted Total', value: '$14.50 (Sample)', kind: 'ocr' },
    ],
    suggestedQuestions: [
      'Summarize the line items',
      'Convert total to EUR',
    ],
    sources: [],
  },
];

export const SUGGESTED_AI_ACTIONS = [
  {
    id: 'action-object',
    title: 'Identify Objects',
    description: 'Point at electronics, plants, landmarks, or everyday items.',
    mode: 'auto',
    prompt: 'Identify this object and explain key details.',
  },
  {
    id: 'action-ocr',
    title: 'Extract Document Text',
    description: 'Read receipts, labels, signs, and printed pages cleanly.',
    mode: 'ocr',
    prompt: 'Extract and structure all readable text from this image.',
  },
  {
    id: 'action-food',
    title: 'Analyze Meal & Nutrition',
    description: 'Get approximate ingredient & nutrition estimates.',
    mode: 'food',
    prompt: 'Identify this meal and estimate approximate nutrition.',
  },
  {
    id: 'action-product',
    title: 'Verify Product Specs',
    description: 'Look up specifications and verified details.',
    mode: 'product',
    prompt: 'Identify this product and verify its specifications.',
  },
];
