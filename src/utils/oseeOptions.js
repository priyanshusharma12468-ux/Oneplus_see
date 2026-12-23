import { Copy, Box, Languages, Scan, Apple, WandSparkles } from 'lucide-react';

export const LENS_MODE_OPTIONS = [
  {
    id: 'auto',
    label: 'Auto detect',
    backendMode: 'auto',
    defaultPrompt: '',
    icon: Scan,
    badgeBg: 'linear-gradient(135deg, #60a5faaa, #185bd8c9)',
  },
  { id:'translate', label:'Translate', icon:Languages, badgeBg:'linear-gradient(145deg,#38c8bd,#2364bf)' },
  {
    id: 'compare',
    label: 'Compare',
    backendMode: 'compare',
    defaultPrompt: '',
    icon: Copy,
    badgeBg: 'linear-gradient(135deg, #9b77f1b0, #dc247fc9)',
  },
  { id: 'nutrition', label: 'Nutrition', icon: Apple, badgeBg:'linear-gradient(135deg,#087653,#3db291)', backendMode: 'auto',
    defaultPrompt: 'Identify the food and summarize nutrition per visible serving. Prefer printed nutrition facts. Label estimates and state portion assumptions. Never invent ingredients or allergens. If no food is visible, say so.' },
  { id: 'inside', label: 'SeeThrough', icon: Box, badgeBg: 'linear-gradient(135deg,#59d6da,#136797)' },
  { id: 'simulate', label: 'Simulate', icon: WandSparkles, badgeBg: 'linear-gradient(135deg,#ffb46e,#c84c72)' },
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
