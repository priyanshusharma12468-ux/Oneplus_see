import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Download, Minus, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { models } from '../utils/seeModels.js';
import { createScene } from '../utils/seeScene.js';
import { downloadModel } from '../utils/downloadModel.js';
import { apiFetch } from '../services/apiClient.js';
import { optimizeImageForUpload, validateImageFile } from '../utils/imageOptimizer.js';
import '../styles/seeThrough.css';

const groups = {
  Explore: ['X-ray', 'Explode', 'Section', 'Remove', 'Flow', 'Compare'],
  Learn: ['How it works', 'Materials', 'Build', 'What if', 'Evolution', 'Quiz', 'AI Professor'],
};
function toolLabel(tool, id) {
  if (tool === 'Build') return id === 'flower' ? 'Growth' : 'Manufacturing';
  return { Remove: 'Disassembly', Section: 'Cross-section', Flow: 'Energy & flow', 'What if': 'What if?' }[tool] || tool;
}
const levels = ['Beginner', 'Intermediate', 'Engineering'];
const path = '/api/seethrough';

async function identify(file, signal) {
  const body = new FormData();
  body.append('image', file);
  const result = await apiFetch(path, { method: 'POST', body, signal });
  if (result.model === 'custom' && result.diagram?.parts?.length === 4) return result;
  if (!Object.hasOwn(models, result.model)) throw new Error('No matching object. Centre one item in good light and keep its label visible.');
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
  const [other, setOther] = useState(null);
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
    setOther(null);
    setMessage('Identifying second photo…');
    try {
      const result = await identify(await optimizeImageForUpload(file), controller.signal);
      if (!controller.signal.aborted) { setOther(result); setMessage(''); }
    } catch {
      if (!controller.signal.aborted) setMessage('Could not match the second photo. Try a clearer view.');
    }
  }
  return <>
    <div className="st-line">
      <label className="st-upload">Second photo<input type="file" accept="image/*" onChange={load} /></label>
    </div>
    {message && <p>{message}</p>}
    {other && <>
    <div className="st-pair">
      {[first, other].map((entry, i) => <div key={i}>
        <strong>{entry.name || lessonFor(entry).name}</strong>
        <Diagram controls={false} scene={{ ...scene, yaw: entry.yaw, tilt: entry.tilt, id: entry.model, title: lessonFor(entry).name, shell: lessonFor(entry).shell, parts: lessonFor(entry).parts, focus: 0 }} />
        <p>{lessonFor(entry).flow}</p>
      </div>)}
    </div>
    <Professor compare key={JSON.stringify([other, context])}
      context={{ ...context, other: other.model, secondProduct: other.name }} />
    </>}
  </>;
}

function Explorer({ subject, photo, onClose }) {
  const [reading, setReading] = useState(false);
  const [image, setImage] = useState(null);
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
  const [menu, setMenu] = useState(null);
  const part = model.parts[focus];
  const lesson = [part.purpose, part.connection, part.engineering].slice(0, level+1).join(' ');
  const selected = tool === 'Quiz' ? (guess === quiz ? quiz : -1) : focus;
  const scene = { id, box, image, yaw: subject.yaw, tilt: subject.tilt, title: model.name, labelAll: tool === 'Diagram', shell: model.shell, parts: model.parts, focus: selected, reveal: tool === 'X-ray' ? reveal : tool === 'Diagram' ? 0.68 : 0.91,
    spread: tool === 'Explode' ? spread : 0, cut: tool === 'Section' ? cut : 1,
    hidden: tool === 'Remove' ? hidden : [], play: tool === 'How it works', paused: !running,
    flow: tool === 'Flow', step: tool === 'Build' ? step : 4 };
  const context = { model: id, part: part.name, product: name, level: levels[level] };
  const sliders = { 'X-ray': [reveal, setReveal], Explode: [spread, setSpread], Section: [cut, setCut] };
  const slider = sliders[tool];
  const details = {
    'How it works': model.flow, Flow: model.flow, Materials: 'Typical material · ' + part.material + '. ' + part.connection,
    'What if': part.failure, Build: model.parts[step].build,
    Evolution: model.past + ' ' + model.now,
  };
  const text = tool === 'Diagram' ? (subject.visible || model.flow) + ' ' + lesson : details[tool] || lesson;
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
    setMenu(null);
  }
  function pick(i) {
    setMenu(null);
    if (tool === 'Diagram' && partStrip.current) {
      const el = partStrip.current;

      panel.current.scrollTop = el.offsetTop;
    }
    stopVoice();
    select(i);
    if (tool === 'Quiz') setGuess(i);
    else if (['Build','Evolution','How it works','Flow'].includes(tool)) switchTool('Diagram');
  }
  return <>
    <header className="st-line">
      <button aria-label="Back to scanner" onClick={onClose}><ArrowLeft /></button>
      <div className="st-heading"><small>SEETHROUGH</small><strong>{name || model.name}</strong></div>
      <button aria-pressed={reading} onClick={() => { stopVoice(); setMenu(null); setReading(!reading); }}>
        <BookOpen /> {reading ? '3D view' : 'Read'}
      </button>
      <button aria-label="Download offline model" title="Download offline model" onClick={() => downloadModel(id, model)}><Download /></button>
    </header>
    {reading ? <article className="st-reader">
      <img src={photo} alt="Original scan" />
      <small>Visible in your photo</small>
      <h2>{name || model.name}</h2>
      <p>{subject.visible}</p>
      <div className="st-note">The diagram illustrates a typical design. A photo cannot confirm the internal layout or materials.</div>
      <h3>How it works</h3>
      <p>{model.flow}</p>
      {model.parts.map((item,i) => <section key={item.name}>
        <h3><span>{i+1}</span>{item.name}</h3>
        <p>{item.purpose} {item.connection}</p>
        <dl className="st-facts">
          <dt>Typical material</dt><dd>{item.material}</dd>
          <dt>Principle</dt><dd>{item.engineering}</dd>
          <dt>If it fails</dt><dd>{item.failure}</dd>
        </dl>
        <button onClick={() => { select(i); setTool('Diagram'); setReading(false); }}>View in 3D</button>
      </section>)}
    </article> : <>
    {tool !== 'Compare' && <div className="st-stage">
      <img hidden src={photo} alt="" onLoad={e => setImage(e.currentTarget)} />
      <Diagram scene={scene} select={pick} />
      <span className="st-caption">Conceptual model · Drag to rotate</span>
    </div>}
    <nav aria-label="SeeThrough tools" className="st-tools">
      <button aria-pressed={!menu && tool === 'Diagram'} onClick={() => switchTool('Diagram')}>Diagram</button>
      {Object.entries(groups).map(([name, items]) =>
        <button key={name} aria-expanded={menu === name} aria-controls="st-options"
          aria-pressed={menu ? menu === name : items.includes(tool)}
          onClick={() => {
            setMenu(menu === name ? null : name);
            panel.current.scrollTop = 0;
          }}>{name}<span aria-hidden="true">{menu === name ? '−' : '+'}</span></button>
      )}
    </nav>
    <section ref={panel} className="st-panel">
      <div id="st-options" hidden={!menu}>
        {menu && <div className="st-options">
          {groups[menu].map(item => <button key={item} aria-pressed={tool === item}
            onClick={() => switchTool(item)}>{toolLabel(item,id)}</button>)}
        </div>}
      </div>
      <div hidden={Boolean(menu)}>
      {tool !== 'Diagram' && tool !== 'Compare' && !slider && <small>{toolLabel(tool,id)}</small>}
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
            <small>Visible in your photo</small>
            <p>{subject.visible}</p>
            <small>Typical internal design</small>
            <p>{model.flow}</p>
          </div>}
          <div className="st-line st-part-line" ref={partStrip}>
            {['Evolution','How it works','Flow','Build'].includes(tool)
              ? <strong>{tool === 'Evolution' ? 'Then and now' : tool === 'Build' ? part.name : model.name}</strong>
              : <select aria-label="Component" className="st-part" value={focus} onChange={event=>pick(+event.target.value)}>
                  {model.parts.map((p,i) => <option key={p.name} value={i}>
                    {i+1} · {p.name}{scene.hidden.includes(i) && ' · removed'}
                  </option>)}
                </select>}
            {!details[tool] && <select aria-label="Learning level" value={level} onChange={e => { stopVoice(); setLevel(+e.target.value); }}>
              {levels.map((l,i) => <option value={i} key={l}>{l}</option>)}
            </select>}
            {'speechSynthesis' in window && <button aria-label={speaking ? 'Stop narration' : 'Narrate'} onClick={narrate}>
              {speaking ? <VolumeX /> : <Volume2 />}</button>}
          </div>
          <p>{tool === 'Diagram' ? lesson : text}</p>
          {tool === 'Diagram' && <>
            <dl className="st-facts">
              <dt>Typical material</dt><dd>{part.material}</dd>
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
      </div>
    </section>
    </>}
  </>;
}

export default function SeeThrough({ file, photo, onClose, trackLight }) {
  const [subject, setSubject] = useState(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await identify(file, controller.signal);
        if (!controller.signal.aborted) setSubject(result);
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error.message.startsWith('No matching')
          ? error.message : 'Identification unavailable. Check your connection and try again.');
      }
    }, 50);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [file]);
  return <div className="osee-desktop-stage">
    <main className="osee-mobile-viewport see-through" onPointerDownCapture={trackLight} onPointerMoveCapture={trackLight}>
      {subject ? <Explorer subject={subject} photo={photo} onClose={onClose}/> :
        <div className="st-scan">
          <img alt="Frozen frame" src={photo} />
          <small>SEETHROUGH</small>
          <h2>{message ? 'No diagram yet' : 'Examining your photo…'}</h2>
          {message && <p role="status">{message}</p>}
          <button onClick={onClose}><ArrowLeft /> {message ? 'Retake photo' : 'Cancel'}</button>
        </div>}
    </main>
  </div>;
}
