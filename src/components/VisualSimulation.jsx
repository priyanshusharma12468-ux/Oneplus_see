import {Selection} from '../components/Selection.jsx';
import { StatusMark, LuminousMark } from './LuminousMark.jsx';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, ImagePlus, Lasso, Mic, Move, SlidersHorizontal, SquareDashed, Undo2, WandSparkles, X } from 'lucide-react';
import { apiFetch } from '../services/apiClient.js';
import { editSource, applyEdit, localPreview, requestedColour, bounds, clamp, encode, hasArea, loadCanvas, selectionMask, transformSelection } from '../utils/simulation.js';
import { validateImageFile } from '../utils/imageOptimizer.js';
import '../styles/simulation.css';

const materials = ['Matte','Gloss','Wood','Metal','Fabric','Leather','Stone'];
const tools = [['Box',SquareDashed],['Outline',Lasso],['Move',Move]];
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

function PhotoStage({ source, points, setPoints, tool, setTool, locked, select }) {
  const image = useRef(null);
  const gesture = useRef(null);
  const frame = useRef(null);
  const [fit, setFit] = useState({});
  useEffect(()=>{
    const element = frame.current;
    function size() {
      const scale = Math.min(element.clientWidth/source.width, element.clientHeight/source.height);
      setFit({ width: source.width*scale, height: source.height*scale });
    }
    const observer = new ResizeObserver(size);
    observer.observe(element);
    size();
    return () => observer.disconnect();
  },[source]);
  useEffect(()=>{
    const ctx=image.current.getContext('2d');
    ctx.clearRect(0,0,source.width,source.height);
    ctx.drawImage(source,0,0);
  },[source]);

  function location(e) {
    const rect=e.currentTarget.getBoundingClientRect();
    return [clamp((e.clientX-rect.left)*1000/rect.width),clamp((e.clientY-rect.top)*1000/rect.height)];
  }
  function start(e) {
    if (!e.isPrimary || locked || e.button !== 0) return;
    const origin=location(e);
    const action=e.target.dataset.action || tool;
    if ((action==='Move' || action==='resize') && !hasArea(points)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { origin, action, points:action==='Outline' ? [origin] : points, previous:points };
  }
  function move(e) {
    if (!gesture.current || !e.isPrimary) return;
    setPoints(transformSelection(gesture.current,location(e)));
  }
  function finish(e) {
    if (!gesture.current || !e.isPrimary) return;
    const g=gesture.current;
    gesture.current=null;
    const end=location(e);
    if (Math.hypot(g.origin[0]-end[0],g.origin[1]-end[1])<6 && g.action!=='Outline') {
      setPoints(g.previous);
      select(end);
      return;
    }
    const next=transformSelection(g,end);
    setPoints(hasArea(next) ? next : g.previous);
    if (hasArea(next)) setTool('Move');
  }
  const box = hasArea(points) && bounds(points);
  return <div ref={frame} className="vs-frame">
    <div className="vs-image" style={fit}>
      <canvas ref={image} width={source.width} height={source.height} aria-label="Simulation photo" />
      {!locked && <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Draw or move the selected area"
        onPointerDown={start} onPointerMove={move} onPointerUp={finish}
        onPointerCancel={()=>{ if (gesture.current) setPoints(gesture.current.previous); gesture.current=null; }}>
        {points.length>0 && <polygon points={points.map(p=>p.join(',')).join(' ')} fill="#6c51ff48"
          fillRule="evenodd" stroke="#e9fffe" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
        {box && tool==='Move' && <g data-action="resize">
          <ellipse data-action="resize" cx={box.right} cy={box.bottom} rx={18000/fit.width || 35} ry={18000/fit.height || 35} fill="transparent"/>
          <ellipse data-action="resize" cx={box.right} cy={box.bottom} rx={6800/fit.width || 15} ry={6800/fit.height || 15}
            stroke="#6c51ff" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="white" />
        </g>}
      </svg>}
    </div>
  </div>;
}

export default function VisualSimulation({ photo, onClose, trackLight }) {
  const [provider,setProvider]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    apiFetch('/api/simulation/provider',{signal:controller.signal})
      .then(data=>setProvider(data?.provider || 'gemini'))
      .catch(()=>{if(!controller.signal.aborted) setProvider('gemini');});
    return ()=>controller.abort();
  },[]);
  const [history,setHistory]=useState([]);
  const [points,setPoints]=useState([]);
  const [regions,setRegions]=useState([]);
  const [tool,setTool]=useState('Box');
  const [finding,setFinding]=useState(false);
  const [instruction,setInstruction]=useState('');
  const [colour,setColour]=useState('');
  const [material,setMaterial]=useState('');
  const [size,setSize]=useState('');
  const [reference,setReference]=useState(null);
  const [options,setOptions]=useState(false);
  const [view,setView]=useState('edit');
  const [caption,setCaption]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [listening,setListening]=useState(false);
  const request=useRef(null);
  const speech=useRef(null);
  const body=useRef(null);
  const current=history.at(-1);
  useEffect(()=>{
    if(options) body.current.scrollTop=body.current.scrollHeight;
  },[options]);
  const editing=view==='edit';
  const ready=hasArea(points);
  const paint=colour || requestedColour(instruction);
  const canPreview=Boolean(reference || paint);
  const description=instruction.trim() || (reference ? 'Place this reference in the selection' : colour ? 'Recolour the selection' : '');
  const localLabel=reference ? 'Place reference' : 'Preview colour';

  useEffect(()=>{
    let active=true;
    loadCanvas(photo).then(source=>{ if(active) setHistory([source]); })
      .catch(err=>{ if(active) setError(err.message); });
    return ()=>{ active=false; request.current?.abort(); speech.current?.abort(); };
  },[photo]);

  useEffect(()=>{
    if (!current || !editing) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      setFinding(true);
      setRegions([]);
      try {
        const form=new FormData();
        form.append('image',await encode(current),'scan.jpg');
        const data=await apiFetch('/api/simulation/regions',{method:'POST',body:form,signal:controller.signal});
        if (!controller.signal.aborted) setRegions((data?.regions||[]).filter(r=>hasArea(r.outline)));
      } catch {
        // Manual drawing stays available when detection is offline.
      } finally {
        if (!controller.signal.aborted) setFinding(false);
      }
    },60);
    return ()=>{ clearTimeout(timer); controller.abort(); };
  },[current,editing]);

  function choose(outline) {
    setPoints(outline);
    setTool('Move');
    setError('');
  }
  function selectAt([x,y]) {
    const found=regions.find(({outline})=>{
      let inside=false;
      outline.forEach(([ax,ay],i)=>{
        const [bx,by]=outline[(i+1)%outline.length];
        if ((ay>y)!==(by>y) && x < (bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
      });
      return inside;
    });
    if(found) choose(found.outline);
  }
  function dictate() {
    if(listening) return speech.current?.stop();
    if(!Speech) return setError('Voice input is unavailable in this browser. Type a change instead.');
    const mic=new Speech();
    speech.current=mic;
    mic.lang=navigator.language;
    mic.onresult=e=>setInstruction(value=>(value+' '+e.results[0][0].transcript).trim().slice(0,600));
    mic.onerror=()=>setError('Voice input stopped. Check microphone access or type the change.');
    mic.onend=()=>setListening(false);
    try { mic.start(); setListening(true); setError(''); }
    catch { setError('Could not start voice input.'); }
  }
  async function addReference(e) {
    const file=e.target.files[0];
    e.target.value='';
    if(!file) return;
    const valid=validateImageFile(file);
    if(!valid.valid) return setError(valid.error);
    const url=URL.createObjectURL(file);
    try {
      const ref=await loadCanvas(url,900);
      setReference({name:file.name, canvas:ref, blob:await encode(ref)});
      setError('');
    } catch(err) { setError(err.message); }
    finally { URL.revokeObjectURL(url); }
  }
  function showResult(edited,label) {
    setHistory(prev=>[prev[0],...prev.slice(1).slice(-3),edited]);
    setCaption(label);
    setView('result');
    setOptions(false);
    setRegions([]);
    setError('');
    body.current.scrollTop=0;
  }
  function preview() {
    if (!ready || !current || !canPreview) return;
    const result=localPreview(current,points,paint,reference?.canvas);
    showResult(result,reference ? 'On-device preview · Reference cropped to selection' :
      'On-device preview · Colour only ('+paint+')');
  }
  async function simulate() {
    if (!ready || !current || !description || busy) return;
    if (!instruction.trim() && !material && !size.trim()) return preview();
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    setError('');
    try {
      const form=new FormData();
      const openAI=provider==='openai';
      const source=openAI ? editSource(current) : current;
      form.append('provider',provider);
      form.append('image',await encode(source,openAI?'image/png':'image/jpeg'),openAI?'source.png':'source.jpg');
      form.append('mask',await selectionMask(source,points,openAI),'selection.png');
      if(reference) form.append('reference',reference.blob,'reference.jpg');
      form.append('instruction',description);
      if(colour) form.append('colour',colour);
      if(material) form.append('material',material);
      if(size.trim()) form.append('size',size.trim());
      const blob=await apiFetch('/api/simulation',{method:'POST',body:form,signal:controller.signal});
      const edited=await applyEdit(current,blob,points);
      if(controller.signal.aborted) return;
      showResult(edited,description);
    } catch(err) {
      if (controller.signal.aborted) return;
      if (err.status===429 || err.status>=500 || err.status===0) {
        const reason=err.status===429 ? 'AI image quota reached.' : err.code?.startsWith('EDIT_') ? err.message : 'AI editing is unavailable.';
        if (canPreview && !material && !size.trim() && !reference && !/\b(add|replace|remove|put|move|insert)\b/i.test(instruction)) {
          preview();
          setCaption(reason+' Showing an on-device colour preview only.');
          return;
        }
        setError(reason+' '+(canPreview ? 'Use '+localLabel+' for a local preview.' : 'Choose a colour or attach a reference for a local preview.'));
      } else setError(err.message || 'The edit failed. Please try again.');
    } finally {
      setBusy(false);
      request.current=null;
    }
  }
  async function save() {
    try {
      const url=URL.createObjectURL(await encode(current,'image/png'));
      const a=document.createElement('a');
      a.href=url;
      a.download='Luminous-simulation-'+Date.now()+'.png';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    } catch(err) { setError(err.message); }
  }
  function editAgain(undo) {
    if (undo) {
      setHistory(prev=>prev.slice(0,-1));
      if (editing) { setPoints([]); setTool('Box'); }
    }
    else {
      setPoints([]); setInstruction(''); setColour(''); setSize(''); setMaterial('');
      setReference(null); setTool('Box');
    }
    setError('');
    setOptions(false);
    body.current.scrollTop=0;
    setView('edit');
  }
  return <div className="osee-desktop-stage">
    <main className="osee-mobile-viewport simulation" onPointerDownCapture={trackLight} onPointerMoveCapture={trackLight}>
      <header>
        <button aria-label="Back to scanner" onClick={onClose}><ArrowLeft/></button>
        <StatusMark state={error?'error':listening?'listening':busy?'processing':'idle'} detail={error||undefined}/>
        <div><small>Luminous{provider==='openai'?' · OpenAI edits':''}</small><h2>Visual Simulation</h2></div>
        {history.length>1 && !busy && <button aria-label="Undo last change" onClick={()=>editAgain(true)}><Undo2/></button>}
      </header>
      {current && <PhotoStage source={view==='original'?history[0]:current} points={points}
        setPoints={setPoints} tool={tool} setTool={setTool} locked={!editing||busy} select={selectAt}/>}
      {error && <div role="alert">{error}</div>}
      <div className="vs-body" ref={body}>
        {busy ? <div className="vs-busy" role="status">
          <LuminousMark size={42} state="processing" lightweight/> Creating your simulation…
          <button onClick={()=>request.current?.abort()}>Cancel</button>
        </div> : editing ? <>
          <div className="vs-row">
            {tools.map(([label,Icon])=><button key={label} disabled={label==='Move'&&!ready}
              aria-pressed={tool===label} onClick={()=>setTool(label)}><Icon/>{label}</button>)}
            <button disabled={!points.length} onClick={()=>{setPoints([]);setTool('Box');}}>Clear</button>
          </div>
          <p>{tool==='Move' ? 'Drag to position. Pull the corner to resize.' :
            tool==='Outline' ? 'Trace around the area you want to change.' : 'Tap an object or drag a box on the photo.'}</p>
          <div className="vs-regions">
            {regions.map(({name,outline},i)=><button key={i} aria-pressed={points===outline}
              onClick={()=>choose(outline)}>{name}</button>)}
            {finding && <small role="status">Finding objects…</small>}
            <button onClick={()=>choose([[0,0],[1000,0],[1000,1000],[0,1000]])}>Full photo</button>
          </div>
          <div className="vs-prompt">
            <textarea aria-label="Describe a change" placeholder="What if I paint this wall blue?" rows={2}
              maxLength={600} value={instruction} onChange={e=>setInstruction(e.target.value)}/>
            <button aria-label={listening?'Stop listening':'Speak a change'} aria-pressed={listening}
              onClick={dictate}><Mic/></button>
          </div>
          <div className="vs-row">
            <button aria-expanded={options} onClick={()=>setOptions(!options)}><SlidersHorizontal/>Customize</button>
            {reference ? <button title={reference.name} onClick={()=>setReference(null)} aria-label="Remove reference"><Check/>Reference<X/></button> :
              <label className="vs-file"><ImagePlus/>Reference<input type="file" accept="image/*" onChange={addReference}/></label>}
          </div>
          {options && <div className="vs-options">
            <label>Colour <input type="color" value={colour||'#446ad2'} onChange={e=>setColour(e.target.value)}/></label>
            <button onClick={()=>setColour('')}>{colour || 'Auto'} {colour && '×'}</button>
            <Selection label="Material" value={material} onChange={nextValue=>setMaterial(nextValue)} variant={'sheet'}
              options={[{value:'',label:'Material'},...materials]}/>
            <input aria-label="Approximate dimensions" maxLength={60} placeholder="Size, e.g. 180 cm wide" value={size} onChange={e=>setSize(e.target.value)}/>
            <p>Dimensions are approximate. Place the selection where the change should appear.</p>
          </div>}
        </> : <>
          <div className="vs-row">
            <button aria-pressed={view==='original'} onClick={()=>setView('original')}>Original</button>
            <button aria-pressed={view==='result'} onClick={()=>setView('result')}>Simulation</button>
          </div>
          <p role="status">{caption}</p>
          <button onClick={()=>editAgain(false)}><WandSparkles/>Edit this result</button>
        </>}
      </div>
      {!busy && <footer>
        {editing ? <>
          {canPreview && (instruction.trim() || material || size.trim()) &&
            <button disabled={!ready||listening} onClick={preview}>{localLabel}</button>}
          <button className="vs-main" disabled={!ready||!description||listening||!provider}
            onClick={simulate}><WandSparkles/>{!ready ? 'Select an area' :
              canPreview && !instruction.trim() && !material && !size.trim() ? localLabel : 'Simulate'}</button>
        </> :
          <button className="vs-main" onClick={save}><Download/>Save simulation</button>}
      </footer>}
    </main>
  </div>;
}
