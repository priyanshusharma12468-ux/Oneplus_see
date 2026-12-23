import { readMind, suggestion } from '../services/intelligence.js';
import { Motion } from './Motion.jsx';
import {canDownload,installed} from '../utils/offline.js';
import {trackWorker,quality} from '../performance/engine.js';
import { apiFetch } from '../services/apiClient.js';
import { createProductReader, productRegion } from '../utils/productReader.js';
import { memo, useEffect, useRef, useState } from 'react';
import { ChevronDown, ScanLine } from 'lucide-react';
import runtime from '../../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs?url';
import loader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import binary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import scalarLoader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url';
import scalarBinary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url';
import { createTracker, pickObject, positionCard } from '../utils/liveObjects.js';

function files(wasmLoaderPath, wasmBinaryPath) {
  return { wasmLoaderPath, wasmBinaryPath };
}

async function lookupProduct(image, signal) {
  const body = new FormData();
  body.append('image', image, 'label.jpg');
  const data = await apiFetch('/api/product-id', { method: 'POST', body, signal });
  return data.product || null;
}

function sampleProduct(reader, grid, canvas, video, zoom, target, detections) {
  const region = productRegion(target, detections, canvas.width, canvas.height);
  if (!region) return reader.reset();
  const [x, y, w, h] = region;
  grid.drawImage(canvas, x*canvas.width, y*canvas.height, w*canvas.width, h*canvas.height, 0, 0, 16, 16);
  const pixels = grid.getImageData(0, 0, 16, 16).data;
  // Skip blank views. Capture at camera resolution only when a lookup is due.
  let min = 255, max = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    min = Math.min(min, pixels[i+1]);
    max = Math.max(max, pixels[i+1]);
  }
  if (max - min < 36) return reader.reset();
  return reader.update(target?.label || 'centre', pixels, () => {
    const scale = Math.max(video.clientWidth/video.videoWidth, video.clientHeight/video.videoHeight) * zoom;
    const vw = video.clientWidth / scale, vh = video.clientHeight / scale;
    const crop = document.createElement('canvas');
    const resize = Math.min(1, 960 / Math.max(w*vw, h*vh));
    crop.width = Math.round(w*vw*resize);
    crop.height = Math.round(h*vh*resize);
    crop.getContext('2d').drawImage(video, (video.videoWidth-vw)/2+x*vw, (video.videoHeight-vh)/2+y*vh,
      w*vw, h*vh, 0, 0, crop.width, crop.height);
    return new Promise(resolve => crop.toBlob(resolve, 'image/jpeg', 0.88));
  }, performance.now());
}

function ObjectInfo({ object, onSelect }) {
  const [settings] = useState(readMind);
  const action = suggestion(object.label.toLowerCase(),object.multiple,settings);
  const [expanded, setExpanded] = useState(false);
  return (
    <Motion className="live-object-card" aria-expanded={expanded}
      onDoubleClick={event => event.stopPropagation()}

      style={globalThis.CSS?.supports('translate', '1px')
        ? { left: 0, top: 0, translate: object.left + 'px ' + object.top + 'px' }
        : { left: object.left, top: object.top }}>
      <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)} style={{color:"inherit",textAlign:"inherit",display:"grid",gap:4}}>
      <span className="live-object-title">
        <ScanLine size={15} aria-hidden="true" />
        <strong>{object.name}</strong>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
      <span>{object.category} · {object.description}</span>
      {expanded && (
        <span className="live-object-extra">
          {object.detail || <>{object.confidence}% confidence · {object.x < 0.35 ? 'Left' : object.x > 0.65 ? 'Right' : 'Centre'} of frame</>}
        </span>
      )}
      </button>
      {action && <button type="button" className="live-suggestion" onClick={()=>onSelect(action)}>
        {{inside:'SeeThrough',compare:'Compare',simulate:'Simulate',translate:'Translate'}[action]} →
      </button>}
    </Motion>
  );
}

export function FocusCorners({ bounds }) {
  return <div className="osee-focus-frame" aria-hidden="true" style={bounds}>
    {['tl','tr','bl','br'].map(side => <div key={side} className={'osee-reticle-corner ' + side} />)}
  </div>;
}

export const LiveObjectCard=memo(ObjectCard);
function ObjectCard({ videoRef, zoom, paused, productNames, onSelect, subject }) {
  const cooldown = useRef({ until: 0 });
  const [object, setObject] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [worker, setWorker] = useState(null);

  useEffect(() => {
    let stopped=false,detector;
    async function start(){
      if(!canDownload() && !(await installed())) return;
      if(stopped) return;
      detector = trackWorker(new Worker('/live-detector.js'));
      const fail = (event) => {
        console.warn('Live detection unavailable', event.message || event.data?.error);
        setError(true);
        detector.terminate();
      };
      detector.onerror = fail;
      detector.onmessage = (event) => {
        if (event.data.error) fail(event);
        else if (event.data.ready) setWorker(detector);
      };
      detector.postMessage({ runtime, simd: files(loader, binary), scalar: files(scalarLoader, scalarBinary) });
    }
    // Avoid spinning up the detector while the user swipes through Auto.
    const warmup=setTimeout(()=>start().catch(()=>{if(!stopped)setError(true);}),200);
    return () => {stopped=true;clearTimeout(warmup);detector?.terminate();};
  }, [retry]);

  useEffect(() => {
    if (!worker || paused || error) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });

    const track = createTracker();
    const reader = createProductReader(lookupProduct, cooldown.current);
    const thumbnail = document.createElement('canvas');
    thumbnail.width = thumbnail.height = 16;
    const grid = thumbnail.getContext('2d', { willReadFrequently: true });
    const visibility = () => {
      if (document.hidden) {
        reader.reset();
        setObject(null);
      }
    };
    document.addEventListener('visibilitychange', visibility);
    let timer, stopped = false;
    let lastTime = -1;
    const capture = async () => {
      const video = videoRef.current;
      if (document.hidden || !video || video.readyState < 2 || !video.clientWidth ||
          !video.clientHeight || video.currentTime === lastTime) {
        timer = setTimeout(capture, 250);
        return;
      }
      lastTime = video.currentTime;
      // Match object-fit: cover and the viewfinder's centred digital zoom.
      const scale = Math.max(video.clientWidth / video.videoWidth, video.clientHeight / video.videoHeight) * zoom;
      const w = video.clientWidth / scale;
      const h = video.clientHeight / scale;
      const width=Math.round(480*w/Math.max(w,h)),height=Math.round(480*h/Math.max(w,h));
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      try {
        ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h,
          0, 0, canvas.width, canvas.height);
        const frame = await createImageBitmap(canvas);
        if (stopped) return frame.close();
        worker.postMessage({ frame, time: performance.now(), session }, [frame]);
      } catch {
        if (!stopped) setError(true);
      }
    };
    const session = performance.now();
    function receive({ data }) {
      if (data.session !== session || !data.detections) return;
      const video = videoRef.current;
      const stage = video?.closest('.osee-mobile-viewport')?.querySelector('.osee-reticle-stage');
      const frame = video?.parentElement.getBoundingClientRect();
      const area = stage?.getBoundingClientRect();
      const next = pickObject(data.detections, canvas.width, canvas.height);
      const visible = stage && !document.hidden && stage.clientHeight >= 112;
      const tracked = track(visible && next ? { ...next, ...positionCard(next, frame, area) } : null);
      if (tracked) tracked.multiple = data.detections.length > 1;
      subject.current = tracked && visible ? {name:tracked.name,time:Date.now()} : null;
      let product;
      if (productNames && navigator.onLine && visible && video.readyState >= 2 && video.clientWidth && video.clientHeight) {
        product = sampleProduct(reader, grid, canvas, video, zoom, next, data.detections);
      } else reader.reset();
      if (product) {
        const anchor = next ?? { x: 0.5, bottom: 0.72 };
        setObject({ ...product, ...positionCard(anchor, frame, area), bounds: tracked?.bounds, label: 'product-' + product.name });
      } else setObject(visible ? tracked : null);
      timer = setTimeout(capture, quality().interval);
    }
    worker.addEventListener('message', receive);
    timer = setTimeout(() => {
      setObject(null);
      capture();
    }, 0);
    return () => {
      stopped = true;
      reader.reset();
      document.removeEventListener('visibilitychange', visibility);
      clearTimeout(timer);
      worker.removeEventListener('message', receive);
    };
  }, [worker, videoRef, zoom, paused, error, productNames, subject]);

  return <>
    <FocusCorners bounds={paused || error ? undefined : object?.bounds} />
    {!paused && (error ? (
    <button type="button" className="osee-glass-pill osee-glass-pill--dark"
      onClick={() => { setWorker(null); setError(false); setRetry(n => n + 1); }}>
      Retry live detection
    </button>
    ) : object && <ObjectInfo onSelect={onSelect} key={object.label} object={object} />)}
  </>;
}
