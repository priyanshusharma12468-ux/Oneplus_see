import { motion, useReducedMotion } from 'framer-motion';
import { History, Image as ImageIcon, Plus, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { BottomSheet } from '../components/BottomSheet.jsx';
import { ChatMessage } from '../components/ChatMessage.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { TypingIndicator } from '../components/TypingIndicator.jsx';
import { useAuth } from '../context/authContextValue.js';
import { useChat } from '../hooks/useChat.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { scanService } from '../services/scanService.js';
import { pageVariants } from '../utils/motion.js';

export default function ChatPage() {
  const { conversationId } = useParams();
  const [searchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const { isAuthenticated } = useAuth();
  const { notify } = useNotifications();

  const initialScanId = searchParams.get('scanId');
  const initialQuestion = searchParams.get('q') || '';

  const {
    conversations,
    activeConversationId,
    attachedScanId,
    messages,
    suggestedQuestions,
    sending,
    error,
    sendMessage,
    loadConversationMessages,
    startNewChat,
  } = useChat({
    initialConversationId: conversationId || null,
    initialScanId,
  });

  const [draft, setDraft] = useState(initialQuestion);
  const [fetchedScan, setFetchedScan] = useState(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const messagesEndRef = useRef(null);

  const attachedScan = attachedScanId && isAuthenticated ? fetchedScan : null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }, [messages, sending, prefersReducedMotion]);

  useEffect(() => {
    if (!attachedScanId || !isAuthenticated) return undefined;
    let active = true;
    scanService
      .getScan(attachedScanId)
      .then((res) => {
        if (active) setFetchedScan(res.scan);
      })
      .catch(() => {
        if (active) setFetchedScan(null);
      });
    return () => {
      active = false;
    };
  }, [attachedScanId, isAuthenticated]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (!isAuthenticated) {
      notify({
        title: 'Sign in required',
        message: 'Connect your Supabase account to chat with the AI assistant.',
        type: 'warning',
      });
      return;
    }
    const text = draft;
    setDraft('');
    await sendMessage(text);
  };

  const renderHistoryList = (onPicked) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button
        type="button"
        className="btn btn-secondary"
        style={{ width: '100%', justifyContent: 'flex-start' }}
        onClick={() => {
          startNewChat(null);
          onPicked?.();
        }}
      >
        <Plus size={15} />
        <span>New Conversation</span>
      </button>

      {conversations.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-tertiary)', padding: '12px 6px' }}>
          No past conversations yet.
        </p>
      ) : (
        conversations.map((conv) => (
          <button
            key={conv.id}
            type="button"
            onClick={() => {
              loadConversationMessages(conv.id);
              onPicked?.();
            }}
            className={`sidebar-link ${activeConversationId === conv.id ? 'active' : ''}`}
            style={{ width: '100%', textAlign: 'left' }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {conv.title || 'Visual Assistant Chat'}
            </span>
          </button>
        ))
      )}
    </div>
  );

  return (
    <motion.div
      className="page-stack"
      style={{ maxWidth: 1060 }}
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h1 className="page-title">AI Assistant</h1>
          <p className="page-subtitle">Ask visual questions or follow up on any scan.</p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setHistorySheetOpen(true)}
        >
          <History size={16} />
          <span>History</span>
        </button>
      </div>

      <div className="chat-layout">
        {/* Desktop History Sidebar */}
        <aside className="card chat-history-sidebar" aria-label="Conversation history">
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', paddingInline: 4 }}>
            Conversations
          </div>
          {renderHistoryList()}
        </aside>

        {/* Active Chat Panel */}
        <section className="card chat-panel" aria-label="Chat thread">
          {attachedScan && (
            <div
              style={{
                padding: '10px 14px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                background: 'var(--bg-subtle)',
              }}
            >
              {attachedScan.imageUrl ? (
                <img
                  src={attachedScan.imageUrl}
                  alt={attachedScan.title}
                  style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover' }}
                />
              ) : (
                <ImageIcon size={20} color="var(--text-tertiary)" />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Attached scan context</div>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {attachedScan.title}
                </div>
              </div>
            </div>
          )}

          <div className="chat-messages">
            {messages.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="Start a visual conversation"
                description={
                  isAuthenticated
                    ? 'Ask about an attached scan or pick a suggested question below.'
                    : 'Sign in with Supabase to chat with OSee AI’s multi-turn Chat Agent.'
                }
              />
            ) : (
              messages.map((msg) => <ChatMessage key={msg.id} message={msg} />)
            )}

            {sending && <TypingIndicator />}

            {error && (
              <div
                role="alert"
                style={{
                  fontSize: 13,
                  color: 'var(--accent-danger)',
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--accent-danger-soft)',
                }}
              >
                {error}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Prompts */}
          {suggestedQuestions.length > 0 && (
            <div
              style={{
                padding: '8px 14px',
                display: 'flex',
                gap: 8,
                overflowX: 'auto',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              {suggestedQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="pill-badge"
                  style={{ whiteSpace: 'nowrap', cursor: 'pointer', minHeight: 32 }}
                  onClick={() => setDraft(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="chat-composer">
            <label htmlFor="chat-message-input" className="sr-only">
              Message OSee AI
            </label>
            <input
              id="chat-message-input"
              type="text"
              className="input-field"
              placeholder="Ask a follow-up question..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={sending}
            />
            <button
              type="submit"
              className="btn btn-primary btn-icon"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              style={{ width: 44, height: 44, minHeight: 44, flexShrink: 0 }}
            >
              <Send size={17} />
            </button>
          </form>
        </section>
      </div>

      <BottomSheet
        open={historySheetOpen}
        onClose={() => setHistorySheetOpen(false)}
        title="Conversation History"
      >
        {renderHistoryList(() => setHistorySheetOpen(false))}
      </BottomSheet>
    </motion.div>
  );
}
