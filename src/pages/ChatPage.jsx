import { AskLabel } from '../components/AskLabel.jsx';
import {Feedback} from '../components/Controls.jsx';
import {loadUserPreferences} from '../utils/preferences.js';
import {useActivity,useResume} from '../personal/useActivity.js';
import {dismiss,activityId} from '../personal/activity.js';
import {concise,focusedObject} from '../../shared/output.js';
import {lazy,Suspense} from 'react';
import {requestedTool,revision,textOnly} from '../../shared/interfaceIntent.js';
import AskVoice from '../live/AskVoice.jsx';
import AnswerTools from '../learning/AnswerTools.jsx';
import { StatusMark } from '../components/LuminousMark.jsx';
import {currentOwner} from '../utils/identity.js';
import {loadLocalScans} from '../utils/localScans.js';
import SmartBuy from '../components/SmartBuy.jsx';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  History,
  Image as ImageIcon,
  ImagePlus,
  Plus,
  ArrowUp, ArrowUpRight, ChevronRight, ScanLine, AlignLeft, Lightbulb,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {GuestUsage} from '../components/GuestAccess.jsx';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BottomSheet } from '../components/BottomSheet.jsx';
import { ChatMessage } from '../components/ChatMessage.jsx';
import '../styles/chat.css';
import { TypingIndicator } from '../components/TypingIndicator.jsx';
import { useChat } from '../hooks/useChat.js';
import { useImageUpload } from '../hooks/useImageUpload.js';
import { scanService } from '../services/scanService.js';
import { pageVariants } from '../utils/motion.js';

const Comparison=lazy(()=>import('../learning/Comparison.jsx'));
const Workbench=lazy(()=>import('../interfaces/Workbench.jsx'));
const ideas = [ScanLine, AlignLeft, Lightbulb];
const scanPrompts = ['What am I looking at?', 'Summarize the key details', 'What should I check next?'];
const photoPrompts = ['What can you see in this photo?', 'How can I improve the lighting?', 'How should I frame a clearer shot?'];

function Welcome({unclear, hasScan}) {
  return <div className="ask-welcome">
    <div className="ask-mark" aria-hidden="true"><Sparkles size={31} strokeWidth={1.8}/></div>
    <h2>{unclear?'Let’s get a clearer view':hasScan?'What caught your eye?':'What are you curious about?'}</h2>
    <p>{unclear?'This photo looks dark. Ask for tips or attach a brighter one.':hasScan?'Ask about your scan or start with a suggestion.':'Add a photo or type a question to get started.'}</p>
  </div>;
}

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
    sending,partial,cancel,objectIndex,
    error,
    sendMessage,
    loadConversationMessages,
    startNewChat,
  } = useChat({
    initialConversationId: conversationId || null,
    initialScanId,
    initialObject:initialScanId && /^[0-5]$/.test(searchParams.get('object')) ? Number(searchParams.get('object')) : undefined,
  });

  const template=searchParams.get('tool');
  const row=useResume('chat');
  const [restoring,setRestoring]=useState(Boolean(row));
  const [prefs]=useState(loadUserPreferences);
  useEffect(()=>{if(sending)queueMicrotask(()=>setRestoring(false))},[sending]);
  const [library,setLibrary]=useState(searchParams.has('library'));
  const last=messages.at(-1)?.role==='assistant'?messages.length-1:messages.length-2;
  const reply=messages[last];
  const question=messages[last-1]?.content||'';
  const wantsTool=reply?.role==='assistant'&&!concise(question)&&!textOnly(question)&&(requestedTool(question)||(prefs.examples&&reply.metadata?.learning?.interactive)||
    revision.test(question)&&messages.slice(0,last-1).some(m=>m.metadata?.learning?.interactive||m.role==='user'&&requestedTool(m.content)));
  const [noteError,setNoteError]=useState('');
  const [draft, setDraft] = useState(autoSend?'':row?.data.draft||initialQuestion);
  const [fetchedScan, setFetchedScan] = useState(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const chatMessagesRef = useRef(null);
  const [away,setAway]=useState(false);
  const input=useRef(null);
  useEffect(()=>{
    const el=input.current;
    if(!el)return;
    el.style.height='auto';
    el.style.height=Math.min(el.scrollHeight,136)+'px';
  },[draft]);
  const followLatest = useRef(!row);
  const activity={kind:'chat',conversation:activeConversationId||undefined,scan:attachedScanId||undefined,draft};
  useActivity('chat',activeConversationId||draft?activity:null,activeConversationId?conversations.find(c=>c.id===activeConversationId)?.title||'AI conversation':'Unsent question',
    '.chat-messages',row,!sending&&(!activeConversationId||Boolean(messages.length)));
  useEffect(()=>{
    if(row&&/not found|expired|deleted/i.test(error||'')&&!messages.length)dismiss(row.id);
    if(!draft&&!activeConversationId&&!sending&&!library&&row?.data.draft&&!row.data.conversation)dismiss(row.id);
  },[row,error,messages.length,draft,activeConversationId,sending,library]);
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

  const attachedScan = attachedScanId && (fetchedScan?.scanId || fetchedScan?.id)===attachedScanId ? fetchedScan : null;
  const empty = !messages.length && !sending;
  const focus=focusedObject(attachedScan?.output,objectIndex);
  const starter=empty&&template;
  const unclear = /underexposed|blank image|too dark|unidentifiable/i.test(attachedScan?.title || '');
  const prompts = empty ? (focus ? ['What is this object used for?', 'What details can you confirm?', 'How does it relate to the other objects?'] :
    unclear ? photoPrompts : attachedScanId ? scanPrompts : ["Explain a topic in simple terms","Help me compare two products","Create a study plan"]) : suggestedQuestions;
  const suggestions = <div className="ask-ideas" aria-label="Suggested questions">
    {prompts.map((question,index)=>{
      const Icon=ideas[index % ideas.length];
      return <button key={question} type="button" disabled={sending} onClick={()=>{
        followLatest.current=true;
        setDraft(question);
        sendMessage(question,attachedFile,attachedPreviewUrl).then(sent=>{
          if(sent){setDraft('');if(attachedFile)clearAttachedImage()}
        });
      }}>
        <Icon size={18}/><span>{question}</span><ArrowUpRight size={16}/>
      </button>;
    })}
  </div>;

  useEffect(() => {
    if (autoSend && initialQuestion && !autoSentRef.current) {
      autoSentRef.current = true;
      sendMessage(initialQuestion).then(sent=>{if(!sent)setDraft(initialQuestion)});
    }
  }, [autoSend, initialQuestion, sendMessage]);

  useEffect(() => {
    const container = chatMessagesRef.current;
    if (!container || !followLatest.current || !messages.length) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: prefersReducedMotion || partial ? 'auto' : 'smooth',
    });
  }, [messages, sending, prefersReducedMotion,partial]);

  useEffect(() => {
    if (!attachedScanId) return undefined;
    let active = true;
    const owner=currentOwner();
    const local=loadLocalScans().find(scan=>scan.id===attachedScanId);
    const source=/^(guest|local):/.test(owner)?Promise.resolve({scan:local}):scanService.getScan(attachedScanId);
    source
      .then((res) => {
        if (active&&owner===currentOwner()) setFetchedScan(res.scan);
      })
      .catch(() => {
        if (active&&owner===currentOwner()) setFetchedScan(local);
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
    followLatest.current = true;
    const sent=await sendMessage(text, photoFile, photoUrl);
    if(sent){clearAttachedImage();setDraft(value=>value===text?'':value);dismiss(activityId(activity));}
  };

  const renderHistoryList = (onPicked) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button className="btn btn-secondary" onClick={()=>{setLibrary(true);onPicked?.();}}>Saved tools</button>
      <button
        type="button"
        className="btn btn-secondary"
        style={{ width: '100%', justifyContent: 'flex-start' }}
        onClick={() => {
          followLatest.current=true;
          setLibrary(false);
          setRestoring(false);setDraft('');startNewChat(null);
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
              followLatest.current=true;
              setLibrary(false);
              setRestoring(true);setDraft('');loadConversationMessages(conv.id);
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
      className="ask-page"
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      <header className="ask-header">
        <button type="button" aria-label="Go back" onClick={()=>window.history.state?.idx>0?navigate(-1):navigate('/')}>
          <ArrowLeft size={20}/>
        </button>
        <h1><StatusMark state={error?'error':sending?'thinking':'idle'} detail={error||undefined}/><AskLabel thinking={sending} paused={!!error}/></h1>
        <AskVoice onCapture={(text,file)=>{followLatest.current=true;sendMessage(text,file);}} disabled={sending} onText={text=>setDraft(value=>(value+' '+text).trim().slice(0,4000))}/>
        {!empty&&<button aria-label="New conversation" disabled={sending} type="button" onClick={()=>{
          startNewChat(null);clearAttachedImage();setDraft('');setLibrary(false);navigate('/chat');
        }}><Plus size={17}/></button>}
        <button aria-label="Chats" type="button" onClick={()=>setHistorySheetOpen(true)}><History size={17}/><span>Chats</span></button>
      </header>
      <div className="chat-layout">
        <section
          className="chat-panel"
          aria-label="Chat thread"
          {...dragHandlers}
        >
          <GuestUsage compact/>
          {attachedScan && (
            <button
              type="button"
              onClick={() =>
                navigate(`/results/${attachedScan.scanId || attachedScan.id}`, {
                  state: { owner:currentOwner(), scan: attachedScan },
                })
              }
              className="ask-context"
            >
              {attachedScan.imageUrl ? <img src={attachedScan.imageUrl} alt=""/> : <ImageIcon size={22}/>}
              <span><small>{focus?'Selected object':'Current scan'}</small><strong>{focus?.label||attachedScan.title}</strong></span>
              <span>View <ChevronRight size={15}/></span>
            </button>
          )}

          <div ref={chatMessagesRef} className="chat-messages"
            onScroll={({currentTarget: el}) => {
              followLatest.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
              setAway(!followLatest.current);
            }}>
            {empty&&!starter&&!library ? <div className="ask-start">
              <Welcome hasScan={attachedScanId} unclear={unclear}/>
              {prompts.length>0 && suggestions}
            </div> : messages.map((msg,i)=><ChatMessage key={msg.id} message={msg} question={messages[i-1]?.content} image={messages[i-1]?.imageUrl||attachedScan?.imageUrl}/>)}

            {(starter||library||wantsTool)&&<div hidden={sending}><Suspense fallback={<small>Preparing tools…</small>}>
              <Workbench key={activeConversationId||'new'} template={starter} library={library} onClose={()=>setLibrary(false)}
                request={wantsTool&&!restoring?{id:reply.id,question,answer:reply.content}:null} onAsk={q=>sendMessage(q)}/>
            </Suspense></div>}
            {!sending&&wantsTool&&Array.isArray(attachedScan?.comparison?.metrics)&&<Suspense fallback={null}>
              <Comparison metrics={attachedScan.comparison.metrics}/>
            </Suspense>}
            {!sending && messages.at(-1)?.role==='assistant' && <AnswerTools restoring={restoring} key={messages.at(-1).id}
              output={reply.metadata?.output} sources={reply.metadata?.sources} responseId={reply.id} hasTool={wantsTool} question={messages.at(-2)?.content||''} answer={messages.at(-1).content}
              metadata={messages.at(-1).metadata?.learning} suggestions={messages.at(-1).metadata?.suggestedQuestions||suggestedQuestions}
              onRegenerate={()=>{followLatest.current=true;sendMessage(question,null,null,reply.id);}}
              onAsk={q=>{followLatest.current=true;sendMessage(q);}}/>}
            {!concise(question) && messages.at(-1)?.metadata?.productQuery && <SmartBuy key={messages.at(-1).id}
              product={messages.at(-1).metadata.productQuery}/>}
            {sending && <>{partial?<div className="ai-response-card" style={{whiteSpace:'pre-wrap'}}>{partial}</div>:<TypingIndicator />}
              <button className="btn" onClick={cancel}>Stop answer</button></>}

            {error&&<Feedback error retry={draft||attachedFile?()=>input.current.form.requestSubmit():undefined}>{error}</Feedback>}

          </div>

          {away&&<button className="ui-action jump-latest" onClick={()=>{
            const el=chatMessagesRef.current;el.scrollTop=el.scrollHeight;
            followLatest.current=true;setAway(false);
          }}>Jump to latest</button>}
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

          {noteError&&<small role="alert">{noteError}</small>}
          <form onSubmit={handleSubmit} className="chat-composer">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.txt,.md"
              onChange={async e=>{
                const file=e.target.files?.[0];
                if(!file||!/[.](txt|md)$/i.test(file.name))return handleAttachInputChange(e);
                e.target.value='';
                const notes=await file.slice(0,16000).text();
                const prefix=(draft.trim()||'Explain these study notes')+'\nSource — '+file.name+'\n';
                if((prefix+notes).length>4000||file.size>16000){
                  setNoteError('Choose an excerpt that fits with your question in 4,000 characters.');
                  return;
                }
                setNoteError('');
                setDraft(prefix+notes);
              }}
              style={{ display: 'none' }}
              aria-label="Attach photo to chat"
            />
            <button
              type="button"
              className="ask-attach"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              aria-label="Attach photo or text notes"
              title="Attach photo or text notes"
            >
              <ImagePlus size={18} />
            </button>
            <label htmlFor="chat-message-input" className="sr-only">
              Message Luminous AI
            </label>
            <textarea ref={input} rows={1} maxLength={4000}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&!matchMedia('(pointer: coarse)').matches){e.preventDefault();e.currentTarget.form.requestSubmit()}}}
              id="chat-message-input"
              enterKeyHint="enter"
              placeholder={attachedFile ? 'Ask about this photo...' : empty ? 'Ask Luminous…' : 'Ask a follow-up…'}
              value={draft}
              onChange={e=>{setDraft(e.target.value);if(!e.target.value&&!activeConversationId)dismiss(activityId(activity));}}
              disabled={sending}
            />
            <button
              type="submit"
              className="ask-send"
              disabled={sending || (!draft.trim() && !attachedFile)}
              aria-label="Send message"
            >
              <ArrowUp size={21} strokeWidth={2.4}/>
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
