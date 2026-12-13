// Inline SVG sticker thumbnails used ONLY for clearly-labeled UI sample previews
const FRUIT_SAMPLE_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 220">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#e8e5c8"/>
        <stop offset="100%" stop-color="#c9c69b"/>
      </linearGradient>
    </defs>
    <rect width="240" height="220" rx="28" fill="url(#bg)"/>
    <ellipse cx="120" cy="155" rx="82" ry="32" fill="#d1d5db"/>
    <path d="M58 106 Q92 42 156 54 Q138 96 84 120 Z" fill="#facc15" stroke="#ca8a04" stroke-width="3"/>
    <path d="M74 118 Q114 62 174 78 Q152 122 96 138 Z" fill="#fde047" stroke="#ca8a04" stroke-width="3"/>
    <circle cx="88" cy="138" r="26" fill="#84cc16" stroke="#4d7c0f" stroke-width="3"/>
    <circle cx="145" cy="142" r="24" fill="#bef264" stroke="#65a30d" stroke-width="3"/>
    <circle cx="178" cy="122" r="20" fill="#65a30d" stroke="#3f6212" stroke-width="3"/>
  </svg>`
)}`;

const DOVE_SAMPLE_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 220">
    <rect width="240" height="220" rx="28" fill="#dad5cf"/>
    <line x1="48" y1="42" x2="178" y2="195" stroke="#8b7355" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="116" cy="108" rx="40" ry="52" transform="rotate(-24 116 108)" fill="#5b6470"/>
    <circle cx="90" cy="60" r="22" fill="#4b5563"/>
    <path d="M90 74 Q112 76 122 96 Q98 96 86 84 Z" fill="#6d8f7d" opacity="0.8"/>
    <polygon points="70,58 55,63 72,68" fill="#1f2937"/>
    <circle cx="83" cy="56" r="3" fill="#f59e0b"/>
  </svg>`
)}`;

const PLANT_SAMPLE_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 220">
    <rect width="240" height="220" rx="28" fill="#d3dcc9"/>
    <path d="M120 158 Q75 110 42 74 Q88 94 120 138 Z" fill="#365314" stroke="#eab308" stroke-width="3"/>
    <path d="M120 158 Q165 110 198 74 Q152 94 120 138 Z" fill="#3f6212" stroke="#eab308" stroke-width="3"/>
    <path d="M120 154 Q96 82 90 36 Q120 76 126 138 Z" fill="#4d7c0f" stroke="#fde047" stroke-width="3"/>
    <path d="M120 154 Q144 82 154 40 Q124 80 116 138 Z" fill="#365314" stroke="#facc15" stroke-width="3"/>
    <path d="M120 162 Q68 134 38 120 Q82 126 120 150 Z" fill="#4d7c0f" stroke="#fde047" stroke-width="2.5"/>
    <path d="M120 162 Q172 134 202 120 Q158 126 120 150 Z" fill="#365314" stroke="#fde047" stroke-width="2.5"/>
  </svg>`
)}`;

/**
 * Clearly marked reference samples showing the ColorOS Luminous card formats.
 * Never impersonates real AI analysis of a user's uploaded photo.
 */
export const SAMPLE_LIBRARY_PREVIEWS = [
  {
    id: 'sample-fruit-platter',
    scanId: 'sample-fruit-platter',
    isSample: true,
    category: 'food',
    title: 'Mixed Fruit Platter',
    summary:
      'Visual estimate for a fresh tropical fruit platter featuring banana, guava, and citrus fruits.',
    confidence: 0.94,
    createdAt: '2026-12-01T10:15:00Z',
    imageUrl: FRUIT_SAMPLE_SVG,
    agentsUsed: ['vision-agent', 'food-agent'],
    nutritionProfile: {
      caloriesValue: '65',
      caloriesUnit: 'kcal/100 g',
      ingredients: ['banana', 'guava', 'citrus'],
      levels: [
        { name: 'Carbohydrate', level: 'Moderate', segments: 3, iconKey: 'carb', estimate: '~16 g' },
        { name: 'Protein', level: 'None', segments: 0, iconKey: 'protein', estimate: '~1 g' },
        { name: 'Fat', level: 'None', segments: 0, iconKey: 'fat', estimate: '~0.3 g' },
        { name: 'Dietary fiber', level: 'Moderate', segments: 3, iconKey: 'fiber', estimate: '~4 g' },
      ],
      highlights: [
        {
          badge: 'Dietary fiber',
          title: 'Dietary Fiber',
          description: "Guava provides a fiber source, contributing to the dish's nutritional profile.",
        },
      ],
      healthTips: [
        'The Mixed Fruit Platter is low in protein; pair with yogurt or nuts for a more balanced snack.',
      ],
    },
    details: [
      { label: 'Calories (Approx. Estimate)', value: '~65 kcal/100 g', kind: 'nutrition', isEstimate: true },
      { label: 'Likely Ingredients (Approx.)', value: 'banana, guava, citrus', kind: 'nutrition', isEstimate: true },
    ],
    suggestedQuestions: [
      'What is the sugar content of banana vs guava?',
      'Suggest a high-protein pairing for this fruit platter',
    ],
    sources: [],
  },
  {
    id: 'sample-rock-dove',
    scanId: 'sample-rock-dove',
    isSample: true,
    category: 'animal',
    title: 'Rock dove',
    summary:
      'A common urban bird known for its iridescent neck feathers and remarkable ability to navigate complex city environments.',
    confidence: 0.96,
    createdAt: '2026-12-01T09:40:00Z',
    imageUrl: DOVE_SAMPLE_SVG,
    agentsUsed: ['vision-agent', 'knowledge-agent'],
    details: [
      { label: 'Appearance', value: 'Blue-gray plumage', kind: 'visual' },
      { label: 'Ecological role', value: 'Scavenger', kind: 'knowledge' },
      { label: 'Habitat', value: 'Urban environments', kind: 'knowledge' },
      { label: 'Diet', value: 'Seeds and grains', kind: 'knowledge' },
    ],
    safetyPrecautions: [],
    suggestedQuestions: [
      'How do rock doves navigate over long distances?',
      'What do urban rock doves typically nest on?',
    ],
    sources: [],
  },
  {
    id: 'sample-sansevieria',
    scanId: 'sample-sansevieria',
    isSample: true,
    category: 'plant',
    title: 'Sansevieria trifasciata Hahnii',
    summary:
      'A compact succulent featuring stiff, sword-shaped leaves with striking yellow margins that form a dense, elegant rosette.',
    confidence: 0.95,
    createdAt: '2026-12-01T08:20:00Z',
    imageUrl: PLANT_SAMPLE_SVG,
    agentsUsed: ['vision-agent', 'knowledge-agent'],
    details: [
      { label: 'Safety tip', value: 'Toxic if ingested', kind: 'knowledge' },
      { label: 'Plant type', value: 'Succulent', kind: 'visual' },
      { label: 'Growing environment', value: 'Indirect sunlight', kind: 'knowledge' },
      { label: 'Care tips', value: 'Low water requirement', kind: 'knowledge' },
    ],
    safetyPrecautions: [
      {
        title: 'Toxicity risk',
        description:
          'This plant contains saponins that cause significant gastrointestinal distress if ingested by pets.',
      },
      {
        title: 'Irritant potential',
        description: 'Contact with the sap may cause mild skin irritation for sensitive individuals.',
      },
    ],
    suggestedQuestions: [
      'How often should I water a Bird’s Nest snake plant?',
      'Is this plant safe around cats and dogs?',
    ],
    sources: [],
  },
];

export const SUGGESTED_AI_ACTIONS = [
  {
    id: 'action-object',
    title: 'Object encyclopedia',
    description: 'Identify plants, animals, products, and everyday items.',
    mode: 'vision',
    prompt: 'Identify this subject and provide encyclopedia facts.',
  },
  {
    id: 'action-food',
    title: 'Nutrition analysis',
    description: 'Get approximate kcal, macro bars, and dietary tips.',
    mode: 'food',
    prompt: 'Identify this meal and estimate approximate nutrition.',
  },
  {
    id: 'action-ocr',
    title: 'Document & OCR',
    description: 'Read receipts, labels, signs, and printed pages cleanly.',
    mode: 'ocr',
    prompt: 'Extract and structure all readable text from this image.',
  },
  {
    id: 'action-product',
    title: 'Verify product specs',
    description: 'Look up specifications and verified details.',
    mode: 'product',
    prompt: 'Identify this product and verify its specifications.',
  },
];
