// In-memory session store used while Supabase database is bypassed.
export const memoryStore = {
  scans: new Map(),
  conversations: new Map(),
  messages: new Map(),
  savedItems: new Map(),
};
