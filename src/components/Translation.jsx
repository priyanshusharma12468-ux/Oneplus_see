import { StatusMark } from './LuminousMark.jsx';
import { scoped, personalStorage } from '../utils/identity.js';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, BookOpen, Languages, Loader2, Trash2, Volume2 } from 'lucide-react';
import { codeFor, convertPrices, languages, localTranslate, translate } from '../utils/translation.js';
import '../styles/translation.css';

const savedKey='lumio.translations.v1';
function savedReads(){
  try {const list=JSON.parse(personalStorage().getItem(scoped(savedKey)));return Array.isArray(list)?list:[];}
  catch {return [];}
}
function speak(text,lang){
  window.speechSynthesis.cancel();
  const speech=new SpeechSynthesisUtterance(text);
  speech.lang=lang;
  window.speechSynthesis.speak(speech);
}
function Passage({label,text,lang}){
  if(!text) return null;
  return <article>
    <div className="tr-line"><strong>{label}</strong>
      {lang && window.speechSynthesis && <button aria-label={'Read '+label+' aloud'} onClick={()=>speak(text,lang)}><Volume2/></button>}
    </div>
    <p dir="auto" lang={lang}>{text}</p>
  </article>;
}
function Prices({prices}){
  const [currency,setCurrency]=useState(()=>personalStorage().getItem(scoped('lumio.currency'))||'INR');
  const [lines,setLines]=useState([]);
  useEffect(()=>{
    const controller=new AbortController();
    convertPrices(prices,currency,controller.signal)
      .then(values=>{if(!controller.signal.aborted)setLines(values);})
      .catch(()=>{if(!controller.signal.aborted)setLines(['Exchange rates unavailable']);});
    return ()=>controller.abort();
  },[prices,currency]);
  return <article><div className="tr-line"><strong>Prices</strong>
    <select value={currency} aria-label="Preferred currency" onChange={e=>{
      setLines([]);setCurrency(e.target.value);personalStorage().setItem(scoped('lumio.currency'),e.target.value);
    }}>{(Intl.supportedValuesOf?.('currency')||['INR','USD','GBP','EUR','JPY','AUD','CAD']).map(c=><option key={c}>{c}</option>)}</select>
    </div>
    {lines.map((line,i)=><p key={i}>{line}</p>)}
    <small>Printed prices · {prices.map(p=>p.quote).join(', ')} · Indicative rates from Frankfurter</small>
  </article>;
}
export default function Translation({offline,setOffline,file,photo,onClose,target,setTarget,initialQuestion,initialRegion,trackLight}){
  const [style,setStyle]=useState('Simple');
  const [tab,setTab]=useState('Read');
  const [doc,setDoc]=useState(()=>initialRegion && (offline || !navigator.onLine) ? {
    original:initialRegion.text||'',
    translated:initialRegion.translated||initialRegion.text||'',
    language:initialRegion.sourceLang||'en',
    target:initialRegion.targetLang||codeFor(target),
    style:'Simple',
    category:'Instant capture',
    offline:true,
    highlights:[],
    prices:[],
  } : null);
  const [text,setText]=useState(()=>initialRegion?.text||'');
  const [source,setSource]=useState(()=>initialRegion?.sourceLang && languages[initialRegion.sourceLang] ? initialRegion.sourceLang : (target==='English'?'hi':'en'));
  const [local,setLocal]=useState(offline || !navigator.onLine);
  const [question,setQuestion]=useState(initialQuestion||'');
  const [answer,setAnswer]=useState(null);
  const [saved,setSaved]=useState(savedReads);
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const request=useRef(null);
  const [usePhoto,setUsePhoto]=useState(Boolean(file));
  const [history,setHistory]=useState(!file && !initialRegion && saved.length>0);

  useEffect(()=>()=>{request.current?.abort();window.speechSynthesis?.cancel();},[]);
  function clear(){
    setDoc(null);setAnswer(null);setNotice('');setTab('Read');
    window.speechSynthesis?.cancel();
  }
  async function run(task){
    if(busy) return;
    const follow=task==='reply'||task==='ask';
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);setNotice('');setAnswer(null);
    try {
      if(follow){
        if (offline) throw Error('Turn off offline mode to ask AI or draft a reply.');
        setAnswer(await translate({task,text:doc.original,target:doc.target,style,question:question.trim()},null,controller.signal));
        return;
      }
      const code=codeFor(target);
      let next;
      if(local){
        let input=text.trim();
        if(usePhoto){
          if(!window.TextDetector) throw Error('On-device camera reading is unavailable. Switch to typed text or use an online scan.');
          const bitmap=await createImageBitmap(file);
          try {input=(await new window.TextDetector().detect(bitmap)).map(t=>t.rawValue).join('\n');}
          finally {bitmap.close();}
          if(!input) throw Error('No text detected. Type the text instead.');
        }
        next=await localTranslate(input,source,code);
        if(!next){setNotice('Language pair ready for on-device use.');return;}
      } else {
        const data=await translate({task:'read',target:code,style,text:usePhoto?'':text.trim()},usePhoto?file:null,controller.signal);
        next=data.translation;
        if(!next) throw Error('No readable text found. Try a closer, steadier photo.');
      }
      if(!controller.signal.aborted){
        setDoc(next);setHistory(false);setTab(initialQuestion && !next.offline?'Ask':'Read');
      }
    } catch(err){if(!controller.signal.aborted)setNotice(err.message);}
    finally {if(!controller.signal.aborted)setBusy(false);}
  }

  // Delay the initial photo/prefill request to avoid duplicate work during a strict-mode remount.
  const readInitial=useEffectEvent(()=>{if (!local && (usePhoto || initialRegion?.text)) run('read');});
  useEffect(()=>{
    if((!file && !initialRegion?.text) || !navigator.onLine) return;
    const timer=setTimeout(()=>readInitial(),80);
    return ()=>clearTimeout(timer);
  },[file, initialRegion]);

  function store(list){
    try {personalStorage().setItem(scoped(savedKey),JSON.stringify(list));setSaved(list);setNotice('Saved translations updated on this device.');}
    catch {setNotice('Could not save. Check browser storage.');}
  }
  function changeTab(name){setTab(name);setAnswer(null);setNotice('');}
  const follow=tab==='Ask'||tab==='Reply';
  const current=doc && saved.some(d=>d.original===doc.original && d.target===doc.target && d.style===doc.style);
  return <div className="osee-desktop-stage">
    <main className="osee-mobile-viewport translator" onPointerDownCapture={trackLight} onPointerMoveCapture={trackLight}>
      <header className="tr-line">
        <button aria-label="Back to scanner" onClick={onClose}><ArrowLeft/></button>
        <strong className="luminous-thinking"><StatusMark state={busy?'translating':'idle'}/> Translate</strong>
        <button disabled={busy} aria-pressed={history} onClick={()=>{setHistory(!history);setNotice('');}}><BookOpen/>Saved</button>
      </header>
      <div className="tr-scroll">
      {history ? <>
        <h2>Saved on this device</h2>
        {!saved.length && <p>Save a translation to keep its explanation here.</p>}
        {saved.map((entry,i)=><div className="tr-line" key={i}>
          <button className="tr-saved" onClick={()=>{
            clear();setDoc(entry);setText(entry.original);setUsePhoto(false);setHistory(false);
            setLocal(offline||Boolean(entry.offline));setStyle(entry.style||'Simple');setTarget(languages[entry.target]);setSource(languages[entry.language]?entry.language:'en');
          }}>{entry.original.slice(0,72)} → {entry.translated.slice(0,72)}</button>
          <button aria-label="Delete translation" onClick={()=>store(saved.filter((_,n)=>n!==i))}><Trash2/></button>
        </div>)}
      </> : <>
        {usePhoto && <img className="tr-photo" src={photo} alt="Text to translate"/>}
        <div className="tr-line">
          {local && !doc ? <select aria-label="Source language" value={source} disabled={busy} onChange={e=>setSource(e.target.value)}>
            {Object.entries(languages).map(([code,name])=><option key={code} value={code}>{name}</option>)}
          </select> : <strong>{languages[doc?.language]||doc?.language||'Detect language'}</strong>}
          <span>→</span>
          <select aria-label="Translate into" disabled={busy} value={target} onChange={e=>{clear();setTarget(e.target.value);}}>
            {Object.values(languages).map(l=><option key={l}>{l}</option>)}
          </select>
        </div>
        {!doc && <>
          {!usePhoto && <textarea aria-label="Source text" placeholder="Type or paste text" maxLength={8000} value={text}
            onChange={e=>setText(e.target.value)} disabled={busy}/>}
          <div className="tr-line">
            {file && <button disabled={busy} onClick={()=>{setNotice('');setUsePhoto(!usePhoto);}}>{usePhoto?'Type text':'Use photo'}</button>}
            <button disabled={busy} aria-pressed={local} onClick={()=>{setNotice('');setOffline(!local);setLocal(!local);}}>Offline {local?'on':'off'}</button>
            {!local && <select disabled={busy} aria-label="Explanation style" value={style} onChange={e=>setStyle(e.target.value)}>
              {['Simple','Detailed','Technical','Child-friendly'].map(s=><option key={s}>{s}</option>)}
            </select>}
          </div>
          <small>{local?'Downloads the selected language pair if supported. Offline photo reading also needs a browser text detector.':'Gemini reads printed text and legible handwriting. Check uncertain words against the original.'}</small>
          <button className="tr-primary" disabled={busy||(!usePhoto&&!local&&!text.trim())} onClick={()=>run('read')}>
            <Languages/>{local&&!usePhoto&&!text.trim()?'Prepare offline pair':'Translate'}</button>
        </>}
        {doc && <>
          <div className="tr-line"><small>{doc.category}{doc.handwritten?' · Handwritten':''} · {doc.style||'Local'}</small>
            <button disabled={busy} onClick={()=>{clear();setText(doc.original);setUsePhoto(false);setLocal(offline || Boolean(doc.offline));}}>Edit</button>
            <button disabled={current||busy} onClick={()=>store([{...doc,savedAt:Date.now()},...saved])}><Bookmark/>{current?'Saved':'Save'}</button>
          </div>
          {!doc.offline && <nav className="tr-line">{['Read','Explain','Learn','Ask','Reply'].map(name=>
            <button disabled={busy || (offline && ['Ask','Reply'].includes(name))} key={name} aria-pressed={tab===name} onClick={()=>changeTab(name)}>{name}</button>)}</nav>}
          {tab==='Read' && <>
            <Passage label="Translation" text={doc.translated} lang={doc.target}/>
            {doc.highlights.map((item,i)=><article key={i} className="tr-highlight" data-alert={['Warning','Allergen','Restriction'].includes(item.kind)}>
              <strong>{item.kind}</strong><p dir="auto">{item.meaning}</p><small dir="auto">{item.quote}</small>
            </article>)}
            <Passage label="Original" text={doc.original} lang={doc.language}/>
            {!offline && !!doc.prices.length && <Prices prices={doc.prices}/>}
            <small>Verify dates, warnings, ingredients and quantities against the original. Missing highlights do not imply safety.</small>
          </>}
          {tab==='Explain' && <>
            <Passage label="In context" lang={doc.target} text={doc.explanation||'No additional context found.'}/>
            <Passage label="Culture & expressions" lang={doc.target} text={doc.culture}/>
            <button disabled={busy} onClick={()=>{clear();setText(doc.original);setUsePhoto(false);setLocal(offline);}}>Change explanation style</button>
          </>}
          {tab==='Learn' && <>
            <Passage label="Pronunciation" text={doc.pronunciation}/>
            <Passage label="Vocabulary" lang={doc.target} text={doc.vocabulary}/>
            <Passage label="Grammar" lang={doc.target} text={doc.grammar}/>
            <Passage label="Listen to the original" text={doc.original} lang={doc.language}/>
          </>}
          {follow && <form onSubmit={e=>{e.preventDefault();run(tab.toLowerCase());}}>
            <textarea disabled={busy} aria-label={tab} value={question} maxLength={500} onChange={e=>{setQuestion(e.target.value);setAnswer(null);}}
              placeholder={tab==='Ask'?'Ask about this text':'What would you like to say back?'}/>
            <button className="tr-primary" disabled={busy||!question.trim()}>{tab==='Ask'?'Ask Luminous':'Draft reply in '+(languages[doc.target]||doc.target)}</button>
            {answer && <><Passage label={tab==='Ask'?'Answer':'Draft reply'} text={answer.answer} lang={doc.target}/>
              {tab==='Reply' && doc.language!==doc.target && <Passage label="In the original language" text={answer.originalDraft} lang={doc.language}/>}</>}
          </form>}
        </>}
      </>}
      {busy && <p role="status"><Loader2 className="spin-icon"/> {local?'Preparing language model…':'Reading…'}</p>}
      {notice && <p role="status">{notice}</p>}
      </div>
    </main>
  </div>;
}
