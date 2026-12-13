import {currentOwner} from '../utils/identity.js';
import SmartBuy from '../components/SmartBuy.jsx';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  History,
  Image as ImageIcon,
  ImagePlus,
  Plus,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BottomSheet } from '../components/BottomSheet.jsx';
import { ChatMessage } from '../components/ChatMessage.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { TypingIndicator } from '../components/TypingIndicator.jsx';
import { useChat } from '../hooks/useChat.js';
import { useImageUpload } from '../hooks/useImageUpload.js';
import { scanService } from '../services/scanService.js';
import { pageVariants } from '../utils/motion.js';

export default function ChatPage() {
  const navigate = useNavigate();
  const { conversationId } = useParams();
  const [searchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const initialScanId = searchParams.get('scanId');
  const initialQuestion = searchParams.get('q') || '';
  const autoSend = searchParams.get('auto') === '1';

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

  const [draft, setDraft] = useState(autoSend ? '' : initialQuestion);
  const [fetchedScan, setFetchedScan] = useState(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const chatMessagesRef = useRef(null);
  const followLatest = useRef(true);
  const fileInputRef = useRef(null);
  const autoSentRef = useRef(false);

  const {
    file: attachedFile,
    previewUrl: attachedPreviewUrl,
    error: attachError,
    clearImage: clearAttachedImage,
    handleInputChange: handleAttachInputChange,
    dragHandlers,
  } = useImageUpload();

  const attachedScan = attachedScanId ? fetchedScan : null;

  useEffect(() => {
    if (autoSend && initialQuestion && !autoSentRef.current) {
      autoSentRef.current = true;
      sendMessage(initialQuestion);
    }
  }, [autoSend, initialQuestion, sendMessage]);

  useEffect(() => {
    const container = chatMessagesRef.current;
    if (!container || !followLatest.current) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [messages, sending, prefersReducedMotion]);

  useEffect(() => {
    if (!attachedScanId) return undefined;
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
  }, [attachedScanId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if ((!draft.trim() && !attachedFile) || sending) return;
    const text = draft;
    const photoFile = attachedFile;
    const photoUrl = attachedPreviewUrl;
    setDraft('');
    clearAttachedImage();
    followLatest.current = true;
    await sendMessage(text, photoFile, photoUrl);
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
      style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10 }}
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ width: 34, height: 34, minHeight: 34 }}
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            aria-label="Go back"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.025em' }}>Ask Luminous</h1>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: 34, padding: '0 12px', fontSize: 12.5, borderRadius: 9999 }}
          onClick={() => setHistorySheetOpen(true)}
        >
          <History size={14} />
          <span>Chats</span>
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
        <section
          className="card chat-panel"
          style={{ borderRadius: 22 }}
          aria-label="Chat thread"
          {...dragHandlers}
        >
          {attachedScan && (
            <button
              type="button"
              onClick={() =>
                navigate(`/results/${attachedScan.scanId || attachedScan.id}`, {
                  state: { owner:currentOwner(), scan: attachedScan },
                })
              }
              style={{
                padding: '10px 14px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'var(--bg-subtle)',
                textAlign: 'left',
                flexShrink: 0,
              }}
            >
              {attachedScan.imageUrl ? (
                <img
                  src={attachedScan.imageUrl}
                  alt={attachedScan.title}
                  style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }}
                />
              ) : (
                <ImageIcon size={18} color="var(--text-tertiary)" />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 500 }}>
                  Scan context
                </div>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 650,
                    color: 'var(--text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {attachedScan.title}
                </div>
              </div>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: 'var(--accent-lens)',
                  flexShrink: 0,
                }}
              >
                View
              </span>
            </button>
          )}

          <div ref={chatMessagesRef} className="chat-messages"
            onScroll={({currentTarget: el}) => {
              followLatest.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}>
            {messages.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="Ask anything about your scan"
                description="Tap a suggested prompt below or type your own question."
              />
            ) : (
              messages.map((msg) => <ChatMessage key={msg.id} message={msg} />)
            )}

            {messages.at(-1)?.metadata?.productQuery && <SmartBuy key={messages.at(-1).id}
              product={messages.at(-1).metadata.productQuery}/>}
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
          </div>

          {/* Suggested Prompts — Hidden Scrollbar Horizontal Strip */}
          {suggestedQuestions.length > 0 && (
            <div className="osee-prompt-strip">
              {suggestedQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="osee-prompt-chip"
                  onClick={() => {
                    if (!sending) { followLatest.current = true; sendMessage(q); }
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Attached Photo Preview Chip */}
          {(attachedPreviewUrl || attachError) && (
            <div
              style={{
                padding: '8px 12px',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-subtle)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              {attachedPreviewUrl ? (
                <>
                  <img
                    src={attachedPreviewUrl}
                    alt="Attached preview"
                    style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                      Photo attached
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                      Ask a question or tap send
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearAttachedImage}
                    className="btn btn-ghost btn-icon"
                    style={{ width: 30, height: 30, minHeight: 30 }}
                    aria-label="Remove attached photo"
                  >
                    <X size={15} />
                  </button>
                </>
              ) : (
                <div style={{ fontSize: 12.5, color: 'var(--accent-danger)' }}>{attachError}</div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="chat-composer">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              onChange={handleAttachInputChange}
              style={{ display: 'none' }}
              aria-label="Attach photo to chat"
            />
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              aria-label="Attach photo"
              title="Attach photo"
              style={{ width: 40, height: 40, minHeight: 40, borderRadius: 9999, flexShrink: 0 }}
            >
              <ImagePlus size={18} />
            </button>
            <label htmlFor="chat-message-input" className="sr-only">
              Message Luminous AI
            </label>
            <input
              id="chat-message-input"
              type="text"
              className="input-field"
              style={{ borderRadius: 9999, paddingInline: 16, minHeight: 42 }}
              placeholder={attachedFile ? 'Ask about this photo...' : 'Ask a follow-up...'}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={sending}
            />
            <button
              type="submit"
              className="btn btn-primary btn-icon"
              disabled={sending || (!draft.trim() && !attachedFile)}
              aria-label="Send message"
              style={{ width: 42, height: 42, minHeight: 42, borderRadius: 9999, flexShrink: 0 }}
            >
              <Send size={16} />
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
