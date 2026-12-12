import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Box, Download, Minus, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { models } from '../utils/seeModels.js';
import { createScene } from '../utils/seeScene.js';
import { downloadModel } from '../utils/downloadModel.js';
import { apiFetch } from '../services/apiClient.js';
import { optimizeImageForUpload, validateImageFile } from '../utils/imageOptimizer.js';
import '../styles/seeThrough.css';

const tools = ['Diagram', 'X-ray', 'Explode', 'How it works', 'Flow', 'Section', 'Remove', 'Materials',
  'Build', 'What if', 'Compare', 'Evolution', 'Quiz', 'AI Professor'];
const levels = ['Beginner', 'Intermediate', 'Engineering'];
const path = '/api/seethrough';

async function identify(file, signal) {
  const body = new FormData();
  body.append('image', file);
  const result = await apiFetch(path, { method: 'POST', body, signal });
  if (result.model === 'custom' && result.diagram?.parts?.length === 4) return result;
  if (!Object.hasOwn(models, result.model)) throw new Error('No matching model. Choose a teaching example below.');
  return result;
}

function lessonFor(subject) {
  return subject.model === 'custom'
    ? { ...subject.diagram, name: subject.name || 'Everyday object' }
    : models[subject.model];
}

function Diagram({ scene, select, controls = true }) {
  const canvas = useRef(null);
  const view = useRef(null);
  const action = useRef(select);
  useEffect(() => { action.current = select; }, [select]);
  useEffect(() => {
    view.current = createScene(canvas.current, i => action.current?.(i));
    return () => view.current.dispose();
  }, []);
  useEffect(() => { view.current.update(scene); }, [scene]);
  return (
    <div className="st-diagram">
      <canvas ref={canvas} aria-label={scene.title + ' 3D model. Drag to rotate and pinch to zoom.'} />
      {controls && <div className={scene.labelAll ? "st-camera-controls st-centred" : "st-camera-controls"}>
        <button aria-label="Zoom in" onClick={() => view.current.zoom(1.18)}><Plus /></button>
        <button aria-label="Zoom out" onClick={() => view.current.zoom(1/1.18)}><Minus /></button>
        <button aria-label="Reset view" onClick={() => view.current.reset()}><RotateCcw /></button>
      </div>}
    </div>
  );
}

function ModelChoice({ value, choose }) {
  return <select aria-label="Teaching model" value={value} onChange={e => choose(e.target.value)}>
    {value === 'custom' && <option value="custom">Photo model</option>}
    {Object.entries(models).map(([key, m]) => <option key={key} value={key}>{m.name}</option>)}
  </select>;
}

function Professor({ context, compare = false }) {
  const [answer, setAnswer] = useState('');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function send(e) {
    e.preventDefault();
    const text = compare ? 'Compare the internal architectures, including one important difference or shared feature.' : question.trim();
    if (!text || busy) return;
    setBusy(true);
    request.current = new AbortController();
    try {
      const data = await apiFetch(path, { method: 'POST', signal: request.current.signal,
        body: JSON.stringify({ ...context, question: text }) });
      setAnswer(data.answer);
    } catch {
      setAnswer('AI is unavailable. The local component guide still works.');
    } finally { setBusy(false); }
  }
  return <form onSubmit={send}>
    <div className="st-line">
      {!compare && <input aria-label="Question" placeholder="Ask about this part…" maxLength={500}
        value={question} onChange={e => setQuestion(e.target.value)} />}
      <button disabled={busy || (!compare && !question.trim())}>{busy ? 'Thinking…' : compare ? 'Explain differences' : 'Ask'}</button>
    </div>
    {answer && <p aria-live="polite">{answer}</p>}
  </form>;
}

function InternalCompare({ first, context, scene }) {
  const [other, setOther] = useState({ model: first.model === 'phone' ? 'laptop' : 'phone' });
  const [message, setMessage] = useState('');
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function load(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.valid) return setMessage(check.error);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setMessage('Identifying second photo…');
    try {
      const result = await identify(await optimizeImageForUpload(file), controller.signal);
      if (!controller.signal.aborted) { setOther(result); setMessage(''); }
    } catch {
      if (!controller.signal.aborted) setMessage('Could not match the second photo. Choose a model.');
    }
  }
  return <>
    <div className="st-line">
      <ModelChoice value={other.model} choose={model => { request.current?.abort(); setMessage(''); setOther({ model }); }} />
      <label className="st-upload">Second photo<input type="file" accept="image/*" onChange={load} /></label>
    </div>
    {message && <p>{message}</p>}
    <div className="st-pair">
      {[first, other].map((entry, i) => <div key={i}>
        <strong>{entry.name || lessonFor(entry).name}</strong>
        <Diagram controls={false} scene={{ ...scene, id: entry.model, title: lessonFor(entry).name, shell: lessonFor(entry).shell, parts: lessonFor(entry).parts, focus: 0 }} />
        <p>{lessonFor(entry).flow}</p>
      </div>)}
    </div>
    <Professor compare key={JSON.stringify([other, context])}
      context={{ ...context, other: other.model, secondProduct: other.name }} />
  </>;
}

function Explorer({ subject, photo, choose, onClose }) {
  const { model: id, name, box } = subject;
  const model = lessonFor(subject);
  const [focus, select] = useState(0);
  const [tool, setTool] = useState('Diagram');
  const [reveal, setReveal] = useState(0.78);
  const [spread, setSpread] = useState(1);
  const [cut, setCut] = useState(0.62);
  const [hidden, setHidden] = useState([]);
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState(0);
  const [running, setRunning] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [quiz, setQuiz] = useState(0);
  const [guess, setGuess] = useState(null);
  const panel = useRef(null);
  const partStrip = useRef(null);
  const strip = useRef(null);
  const part = model.parts[focus];
  const lesson = [part.purpose, part.connection, part.engineering].slice(0, level+1).join(' ');
  const selected = tool === 'Quiz' ? (guess === quiz ? quiz : -1) : focus;
  const scene = { id, title: model.name, labelAll: tool === 'Diagram', shell: model.shell, parts: model.parts, focus: selected, reveal: tool === 'X-ray' ? reveal : tool === 'Diagram' ? 0.68 : 0.91,
    spread: tool === 'Explode' ? spread : 0, cut: tool === 'Section' ? cut : 1,
    hidden: tool === 'Remove' ? hidden : [], play: tool === 'How it works', paused: !running,
    flow: tool === 'Flow', step: tool === 'Build' ? step : 4 };
  const context = { model: id, part: part.name, product: name, level: levels[level] };
  const sliders = { 'X-ray': [reveal, setReveal], Explode: [spread, setSpread], Section: [cut, setCut] };
  const slider = sliders[tool];
  const details = {
    'How it works': model.flow, Flow: model.flow, Materials: part.material + '. ' + part.connection,
    'What if': part.failure, Build: model.parts[step].build,
    Evolution: model.past + ' ' + model.now,
  };
  const text = tool === 'Diagram' ? (subject.overview || model.flow) + ' ' + lesson : details[tool] || lesson;
  const voice = useRef(null);
  function stopVoice() {
    if (voice.current) window.speechSynthesis?.cancel();
    voice.current = null;
    setSpeaking(false);
  }
  useEffect(() => () => { if (voice.current) window.speechSynthesis?.cancel(); }, []);
  function narrate() {
    if (speaking) return stopVoice();
    const speech = new SpeechSynthesisUtterance(model.name + '. ' + text);
    voice.current = speech;
    speech.onend = speech.onerror = () => { if (voice.current === speech) stopVoice(); };
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
  }
  function switchTool(next) {
    stopVoice();
    setTool(next);
    setRunning(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (next === 'Build') select(step);
    if (next === 'Quiz') setGuess(null);
    if (next === 'Explode') setSpread(1);
    panel.current.scrollTop = 0;
    strip.current.children[tools.indexOf(next)]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function pick(i) {
    if (tool === 'Diagram' && partStrip.current) {
      const el = partStrip.current;
      el.children[i]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      panel.current.scrollTop = el.offsetTop;
    }
    stopVoice();
    select(i);
    if (tool === 'Quiz') setGuess(i);
    else if (['Build','Evolution','How it works','Flow'].includes(tool)) switchTool('Diagram');
  }
  // Centre the visible object within the diagram without distorting the photograph.
  const bounded = box && box[2] > box[0] && box[3] > box[1];
  const centre = bounded ? [(box[1]+box[3])/20, (box[0]+box[2])/20] : [50,50];
  const photoScale = bounded ? Math.min(3, Math.max(1, 750/Math.max(box[2]-box[0], box[3]-box[1]))) : 1;
  return <>
    <header className="st-line">
      <button aria-label="Back to scanner" onClick={onClose}><ArrowLeft /></button>
      <div className="st-heading"><small>SEETHROUGH</small><strong>{name || model.name}</strong></div>
      <ModelChoice value={id} choose={choose} />
      <button aria-label="Download offline model" title="Download offline model" onClick={() => downloadModel(id, model)}><Download /></button>
    </header>
    {tool !== 'Compare' && <div className="st-stage">
      {photo && <img src={photo} alt="Frozen scan" style={{ opacity: 1 - scene.reveal * 0.88,
        objectPosition: centre.join('% ') + '%', transformOrigin: centre.join('% ') + '%',
        transform: 'translate(' + (50-centre[0]) + '%, ' + (50-centre[1]) + '%) scale(' + photoScale + ')' }} />}
      <Diagram scene={scene} select={pick} />
      <span className="st-caption">Conceptual model · Drag to rotate</span>
    </div>}
    <nav aria-label="Explore tools" className="st-tools">
      <div className="st-strip" ref={strip}>
      {tools.map(t => <button key={t} aria-pressed={t === tool} onClick={() => switchTool(t)}>
        {t === 'Build' ? id === 'flower' ? 'Growth' : 'Manufacturing' : t}
      </button>)}
      </div>
      <label className="st-menu">All ▾
        <select aria-label="All tools" value={tool} onChange={e => switchTool(e.target.value)}>
          {tools.map(t => <option key={t} value={t}>
            {t === 'Build' ? id === 'flower' ? 'Growth' : 'Manufacturing' : t}
          </option>)}
        </select>
      </label>
    </nav>
    <section ref={panel} className="st-panel">
      {tool === 'Compare' ? <>
        <h3>Internal comparison</h3>
        <p>Typical layouts. Actual parts vary by model.</p>
        <InternalCompare first={subject} context={context} scene={scene} />
      </> : <>
        {slider && <div className="st-line st-slider">
          <span>{tool}</span>
          <input type="range" aria-label={tool} min="0" max="100" value={Math.round(slider[0]*100)}
            onChange={e => slider[1](Number(e.target.value)/100)} />
          {tool === 'Explode' ? <button onClick={() => setSpread(spread ? 0 : 1)}>{spread ? 'Reassemble' : 'Separate'}</button>
            : <output>{Math.round(slider[0]*100)}%</output>}
        </div>}
        {tool === 'Quiz' ? <>
          <h3>Which part does this?</h3><p>{model.parts[quiz].purpose}</p>
          <div className="st-answers">{model.parts.map((p,i) =>
            <button key={p.name} onClick={() => setGuess(i)}>{p.name}</button>)}</div>
          {guess !== null && <p aria-live="polite">{guess === quiz ? 'Correct!' : 'Try again.'}</p>}
          {guess === quiz && <button onClick={() => { setQuiz((quiz+1)%model.parts.length); setGuess(null); }}>Next question</button>}
        </> : <>
          {tool === 'Diagram' && <div className="st-overview">
            <h3>Inside {name || model.name}</h3>
            <p>{subject.overview || model.flow}</p>
            {subject.overview && <p>{model.flow}</p>}
          </div>}
          {tool !== 'Build' && <div className="st-strip" ref={partStrip} aria-label="Components">
            {model.parts.map((p,i) => <button key={p.name} aria-pressed={i === focus} onClick={() => pick(i)}>
              {tool === 'Diagram' ? (i+1)+' · ' : ''}{p.name}{scene.hidden.includes(i) && ' · removed'}</button>)}
          </div>}
          <div className="st-line">
            <strong>{tool === 'Evolution' ? 'Then and now' : ['How it works','Flow'].includes(tool) ? model.name : part.name}</strong>
            {!details[tool] && <select aria-label="Learning level" value={level} onChange={e => { stopVoice(); setLevel(+e.target.value); }}>
              {levels.map((l,i) => <option value={i} key={l}>{l}</option>)}
            </select>}
            {'speechSynthesis' in window && <button aria-label={speaking ? 'Stop narration' : 'Narrate'} onClick={narrate}>
              {speaking ? <VolumeX /> : <Volume2 />}</button>}
          </div>
          <p>{tool === 'Diagram' ? lesson : text}</p>
          {tool === 'Diagram' && <>
            <dl className="st-facts">
              <dt>Material</dt><dd>{part.material}</dd>
              {level === 0 && <><dt>Connection</dt><dd>{part.connection}</dd></>}
              <dt>If it fails</dt><dd>{part.failure}</dd>
            </dl>
            <button onClick={() => switchTool('AI Professor')}>Ask about {part.name}</button>
          </>}
          {['How it works','Flow'].includes(tool) && <button onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Play'}</button>}
          {tool === 'Remove' && <div className="st-line">
            <button onClick={() => setHidden(hidden.includes(focus) ? hidden.filter(i => i!==focus) : [...hidden,focus])}>
              {hidden.includes(focus) ? 'Restore' : 'Remove'} {part.name}</button>
            <button onClick={() => setHidden([])}>Restore all</button>
          </div>}
          {tool === 'Build' && <div className="st-line">
            {[0,1,2,3].map(i => <button key={i} aria-pressed={step===i} onClick={() => { stopVoice(); setStep(i); select(i); }}>Step {i+1}</button>)}
          </div>}
          {tool === 'AI Professor' && <Professor key={JSON.stringify(context)} context={context} />}
        </>}
      </>}
    </section>
  </>;
}

export default function SeeThrough({ file, photo, onClose }) {
  const [subject, setSubject] = useState(null);
  const [message, setMessage] = useState(file ? 'Creating a labeled 3D diagram…' : '');
  const request = useRef(null);
  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(async () => {
      if (controller.signal.aborted) return;
      try {
        const result = await identify(file, controller.signal);
        if (!controller.signal.aborted) setSubject(result);
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error.message.startsWith('No matching') ? error.message : 'Identification unavailable. Choose a model to explore.');
      }
    }, 50);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [file]);
  function choose(model) {
    request.current?.abort();
    setSubject({ model });
  }
  return <div className="osee-desktop-stage">
    <main className="osee-mobile-viewport see-through">
      {subject ? <Explorer key={subject.model} subject={subject} photo={photo} choose={choose} onClose={onClose}/> :
        <div className="st-library">
          <button onClick={onClose}><ArrowLeft /> Scanner</button>
          {photo && <img alt="Frozen frame" src={photo} />}
          <small>SEETHROUGH</small>
          <h2>Explore inside</h2>
          <p>These 3D models illustrate typical parts. The camera cannot see through objects.</p>
          {message && <p role="status">{message}</p>}
          {Object.entries(models).map(([key,m]) =>
            <button key={key} onClick={() => choose(key)}><Box />{m.name}</button>)}
        </div>}
    </main>
  </div>;
}
