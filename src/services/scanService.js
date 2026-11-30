import { apiFetch } from './apiClient.js';

export const scanService = {
  async analyzeImage({ file, prompt = '', mode = 'auto', onStage, signal }) {
    void onStage;
    const formData = new FormData();
    formData.append('image', file);
    formData.append('prompt', prompt);
    formData.append('mode', mode);

    return apiFetch('/api/scan', {
      method: 'POST',
      body: formData,
      signal,
    });
  },

  async listScans({ search = '', category = '' } = {}) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category && category !== 'all') params.set('category', category);
    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch(`/api/scans${query}`);
  },

  async getScan(scanId) {
    return apiFetch(`/api/scans/${encodeURIComponent(scanId)}`);
  },

  async deleteScan(scanId) {
    return apiFetch(`/api/scans/${encodeURIComponent(scanId)}`, {
      method: 'DELETE',
    });
  },

  async getAgentStatus({ jobId, scanId } = {}) {
    const params = new URLSearchParams();
    if (jobId) params.set('jobId', jobId);
    if (scanId) params.set('scanId', scanId);
    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch(`/api/agents/status${query}`);
  },
};
