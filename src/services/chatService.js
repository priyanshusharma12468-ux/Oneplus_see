import { apiFetch } from './apiClient.js';

export const chatService = {
  async sendMessage({ conversationId = null, scanId = null, message = '', imageFile = null }) {
    if (imageFile) {
      const formData = new FormData();
      formData.append('image', imageFile);
      formData.append('message', message || '');
      if (conversationId) formData.append('conversationId', conversationId);
      if (scanId) formData.append('scanId', scanId);

      return apiFetch('/api/chat', {
        method: 'POST',
        body: formData,
      });
    }

    return apiFetch('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ conversationId, scanId, message }),
    });
  },

  async listConversations() {
    return apiFetch('/api/chat/conversations');
  },

  async getConversationMessages(conversationId) {
    return apiFetch(`/api/chat/conversations/${encodeURIComponent(conversationId)}`);
  },
};
