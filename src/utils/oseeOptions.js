import { Cpu, FileText, Languages, Leaf, Sparkles, Utensils } from 'lucide-react';

export const LENS_MODE_OPTIONS = [
  {
    id: 'vision',
    label: 'Object encyclopedia',
    description: 'Identify plants, animals, gadgets, and everyday objects.',
    icon: Leaf,
    tone: 'emerald',
    badgeBg: 'linear-gradient(135deg, #4ade80, #16a34a)',
  },
  {
    id: 'food',
    label: 'Nutrition analysis',
    description: 'Break down meals, calories, macros, and allergens.',
    icon: Utensils,
    tone: 'amber',
    badgeBg: 'linear-gradient(135deg, #fb923c, #ea580c)',
  },
  {
    id: 'ocr',
    label: 'Scan documents',
    description: 'Extract clean text from pages, notes, receipts, and signs.',
    icon: FileText,
    tone: 'sky',
    badgeBg: 'linear-gradient(135deg, #38bdf8, #0284c7)',
  },
  {
    id: 'translate',
    label: 'Translate',
    description: 'Translate printed or handwritten text across languages.',
    icon: Languages,
    tone: 'purple',
    badgeBg: 'linear-gradient(135deg, #a78bfa, #7c3aed)',
  },
  {
    id: 'auto',
    label: 'Auto detect',
    description: 'Let OSee orchestrate the right vision specialists automatically.',
    icon: Sparkles,
    tone: 'blue',
    badgeBg: 'linear-gradient(135deg, #60a5fa, #2563eb)',
  },
  {
    id: 'electronics',
    label: 'Tech & Gadgets',
    description: 'Inspect hardware, ports, power specs, and devices.',
    icon: Cpu,
    tone: 'indigo',
    badgeBg: 'linear-gradient(135deg, #818cf8, #4f46e5)',
  },
];

export const LANGUAGE_OPTIONS = [
  { id: 'Hindi', code: 'HI', native: 'हिन्दी', color: '#ea580c', bg: '#ffedd5' },
  { id: 'English', code: 'EN', native: 'English', color: '#2563eb', bg: '#dbeafe' },
  { id: 'Spanish', code: 'ES', native: 'Español', color: '#dc2626', bg: '#fee2e2' },
  { id: 'French', code: 'FR', native: 'Français', color: '#4f46e5', bg: '#e0e7ff' },
  { id: 'German', code: 'DE', native: 'Deutsch', color: '#ca8a04', bg: '#fef9c3' },
  { id: 'Japanese', code: 'JA', native: '日本語', color: '#db2777', bg: '#fce7f3' },
  { id: 'Arabic', code: 'AR', native: 'العربية', color: '#059669', bg: '#d1fae5' },
  { id: 'Tamil', code: 'TA', native: 'தமிழ்', color: '#7c3aed', bg: '#ede9fe' },
  { id: 'Telugu', code: 'TE', native: 'తెలుగు', color: '#0284c7', bg: '#e0f2fe' },
  { id: 'Bengali', code: 'BN', native: 'বাংলা', color: '#0d9488', bg: '#ccfbf1' },
];

export const SCANNER_TRANSLATE_PAIRS = [
  { id: 'en-hi', label: 'English → Hindi', nativeTo: 'हिन्दी', code: 'HI', from: 'English', to: 'Hindi (Devanagari script)' },
  { id: 'hi-en', label: 'Hindi → English', nativeTo: 'English', code: 'EN', from: 'Hindi', to: 'English' },
  { id: 'auto-hi', label: 'Auto → Hindi', nativeTo: 'हिन्दी', code: 'HI', from: 'any language', to: 'Hindi (Devanagari script)' },
  { id: 'auto-en', label: 'Auto → English', nativeTo: 'English', code: 'EN', from: 'any language', to: 'English' },
  { id: 'en-es', label: 'English → Spanish', nativeTo: 'Español', code: 'ES', from: 'English', to: 'Spanish' },
  { id: 'en-fr', label: 'English → French', nativeTo: 'Français', code: 'FR', from: 'English', to: 'French' },
  { id: 'en-de', label: 'English → German', nativeTo: 'Deutsch', code: 'DE', from: 'English', to: 'German' },
  { id: 'en-ja', label: 'English → Japanese', nativeTo: '日本語', code: 'JA', from: 'English', to: 'Japanese' },
];
