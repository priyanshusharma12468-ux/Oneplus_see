import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/authContextValue.js';
import { chatService } from '../services/chatService.js';

export function useChat({ initialConversationId = null, initialScanId = null } = {}) {
  const { isAuthenticated } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(initialConversationId);
  const [attachedScanId, setAttachedScanId] = useState(initialScanId);
  const [messages, setMessages] = useState([]);
  const [suggestedQuestions, setSuggestedQuestions] = useState([
    'What should I know about this item?',
    'Summarize key details concisely',
    'Are there care or usage tips?',
  ]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const loadConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingHistory(true);
    try {
      const res = await chatService.listConversations();
      setConversations(res.conversations || []);
    } catch (err) {
      setError(err.message || 'Unable to load conversation history.');
    } finally {
      setLoadingHistory(false);
    }
  }, [isAuthenticated]);

  const loadConversationMessages = useCallback(
    async (conversationId) => {
      if (!isAuthenticated || !conversationId) return;
      setLoadingHistory(true);
      setError(null);
      try {
        const res = await chatService.getConversationMessages(conversationId);
        setActiveConversationId(conversationId);
        setAttachedScanId(res.conversation?.scan_id || null);
        setMessages(res.messages || []);
      } catch (err) {
        setError(err.message || 'Unable to load messages.');
      } finally {
        setLoadingHistory(false);
      }
    },
    [isAuthenticated]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      await Promise.resolve();
      if (!active) return;
      await loadConversations();
      if (active && initialConversationId) {
        await loadConversationMessages(initialConversationId);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [loadConversations, initialConversationId, loadConversationMessages]);

  const startNewChat = useCallback((scanId = null) => {
    setActiveConversationId(null);
    setAttachedScanId(scanId);
    setMessages([]);
    setError(null);
  }, []);

  const sendMessage = useCallback(
    async (text) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return null;

      setError(null);
      const optimisticUser = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: trimmed,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);
      setSending(true);

      try {
        const res = await chatService.sendMessage({
          conversationId: activeConversationId,
          scanId: attachedScanId,
          message: trimmed,
        });

        setActiveConversationId(res.conversationId);
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== optimisticUser.id),
          res.userMessage,
          res.assistantMessage,
        ]);

        if (Array.isArray(res.suggestedQuestions) && res.suggestedQuestions.length) {
          setSuggestedQuestions(res.suggestedQuestions);
        }
        loadConversations();
        return res;
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
        setError(err.message || 'Failed to send message.');
        return null;
      } finally {
        setSending(false);
      }
    },
    [activeConversationId, attachedScanId, sending, loadConversations]
  );

  return {
    conversations,
    activeConversationId,
    attachedScanId,
    setAttachedScanId,
    messages,
    suggestedQuestions,
    loadingHistory,
    sending,
    error,
    sendMessage,
    loadConversationMessages,
    startNewChat,
  };
}
