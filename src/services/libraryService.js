import { apiFetch } from './apiClient.js';

export const libraryService = {
  async saveScan({ scanId, scanResultId = null, notes = null, tags = [] }) {
    return apiFetch('/api/saved', {
      method: 'POST',
      body: JSON.stringify({ scanId, scanResultId, notes, tags }),
    });
  },

  async listSaved() {
    return apiFetch('/api/saved');
  },

  async deleteSaved(savedId) {
    return apiFetch(`/api/saved/${encodeURIComponent(savedId)}`, {
      method: 'DELETE',
    });
  },
};
