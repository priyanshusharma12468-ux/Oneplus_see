import { intelligentRequest } from './intelligence.js';
import { apiFetch } from './apiClient.js';

export const chatService = {
  sendMessage(options) {
    return intelligentRequest('chat', options.message || '', intelligence => chatService.send({...options,intelligence}));
  },
  async send({ intelligence, onPartial,signal, conversationId = null, scanId = null, message = '', imageFile = null }) {
    const stream={signal,onPartial,headers:{Accept:'application/x-ndjson'}};
    if (imageFile) {
      const formData = new FormData();
      formData.append('image', imageFile);
      formData.append('intelligence', JSON.stringify(intelligence));
      formData.append('message', message || '');
      if (conversationId) formData.append('conversationId', conversationId);
      if (scanId) formData.append('scanId', scanId);

      return apiFetch('/api/chat', {
        method: 'POST',
        ...stream,body: formData,
      });
    }

    return apiFetch('/api/chat', {
      method: 'POST',
      ...stream,body: JSON.stringify({ conversationId, scanId, message, intelligence }),
    });
  },

  async listConversations() {
    return apiFetch('/api/chat/conversations');
  },

  async getConversationMessages(conversationId) {
    return apiFetch(`/api/chat/conversations/${encodeURIComponent(conversationId)}`);
  },
};
