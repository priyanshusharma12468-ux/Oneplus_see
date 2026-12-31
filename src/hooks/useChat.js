import { useCallback, useEffect, useState, useRef } from 'react';
import { chatService } from '../services/chatService.js';

export function useChat({ initialConversationId = null, initialScanId = null, initialObject } = {}) {
  const [objectIndex,setObjectIndex]=useState(initialObject);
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
  const [partial,setPartial]=useState('');
  const pending=useRef(null), historyVersion=useRef(0);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const loadConversations = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await chatService.listConversations();
      setConversations(res.conversations || []);
    } catch {
      setConversations([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const loadConversationMessages = useCallback(async (conversationId) => {
    if (!conversationId) return;
    pending.current?.abort();
    const version=++historyVersion.current;
    setLoadingHistory(true);
    setError(null);
    try {
      const res = await chatService.getConversationMessages(conversationId);
      if(version!==historyVersion.current)return;
      setActiveConversationId(conversationId);
      setAttachedScanId(res.conversation?.scan_id || null);
      setObjectIndex(res.conversation?.objectIndex);
      setMessages(res.messages || []);
    } catch (err) {
      if(version===historyVersion.current)setError(err.message || 'Unable to load messages.');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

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
    historyVersion.current++;
    pending.current?.abort();
    setActiveConversationId(null);
    setAttachedScanId(scanId);
    setObjectIndex(undefined);
    setMessages([]);
    setError(null);
  }, []);

  const sendMessage = useCallback(
    async (text, imageFile = null, imagePreviewUrl = null, regenerate) => {
      const trimmed = (text || '').trim();
      if ((!trimmed && !imageFile) || sending) return null;

      setError(null);
      const optimisticUser = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: trimmed || 'Describe and explain what is in this attached photo.',
        imageUrl: imagePreviewUrl || null,
        created_at: new Date().toISOString(),
      };
      if(pending.current)return null;
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort('timeout'),55000);
      let frame=0,latest='';
      pending.current=controller;
      setMessages((prev) => [...prev, optimisticUser]);
      setSending(true);

      try {
        const res = await chatService.sendMessage({
          signal:controller.signal,onPartial:text=>{
            latest=text;
            if(!frame)frame=requestAnimationFrame(()=>{
              frame=0;
              if(!controller.signal.aborted)setPartial(latest);
            });
          },
          conversationId: activeConversationId,
          scanId: attachedScanId,
          objectIndex,regenerate,
          message: trimmed,
          imageFile,
        });

        if(controller.signal.aborted)throw new DOMException("Cancelled","AbortError");
        setActiveConversationId(res.conversationId);
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== optimisticUser.id),
          res.userMessage,
          res.assistantMessage,
        ]);

        setSuggestedQuestions(res.suggestedQuestions || []);
        loadConversations();
        return res;
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
        if(controller.signal.reason==='timeout')setError('The answer took too long. Please try again.');
        else if(!controller.signal.aborted)setError(err.message || 'Failed to send message.');
        return null;
      } finally {
        clearTimeout(timer);
        if(frame)cancelAnimationFrame(frame);
        pending.current=null;
        setPartial('');
        setSending(false);
      }
    },
    [activeConversationId, attachedScanId, objectIndex, sending, loadConversations]
  );

  return {
    conversations,
    activeConversationId,
    attachedScanId,
    objectIndex,
    setAttachedScanId,
    messages,
    suggestedQuestions,
    loadingHistory,
    sending,partial,cancel:()=>pending.current?.abort(),
    error,
    sendMessage,
    loadConversationMessages,
    startNewChat,
  };
}
