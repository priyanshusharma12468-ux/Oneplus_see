import { apiFetch } from './apiClient.js';

export const chatService = {
  async sendMessage({ conversationId = null, scanId = null, message }) {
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
