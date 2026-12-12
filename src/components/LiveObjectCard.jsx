import { useEffect, useState } from 'react';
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

function ObjectInfo({ object }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <button type="button" className="live-object-card" aria-expanded={expanded}
      onDoubleClick={event => event.stopPropagation()}
      onClick={() => setExpanded(!expanded)}
      style={{ left: object.left, top: object.top }}>
      <span className="live-object-title">
        <ScanLine size={15} aria-hidden="true" />
        <strong>{object.name}</strong>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
      <span>{object.category} · {object.description}</span>
      {expanded && (
        <span className="live-object-extra">
          {object.confidence}% confidence · {object.x < 0.35 ? 'Left' : object.x > 0.65 ? 'Right' : 'Centre'} of frame
        </span>
      )}
    </button>
  );
}

export function LiveObjectCard({ videoRef, zoom, paused }) {
  const [object, setObject] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [worker, setWorker] = useState(null);

  useEffect(() => {
    const detector = new Worker('/live-detector.js');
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
    return () => detector.terminate();
  }, [retry]);

  useEffect(() => {
    if (!worker || paused || error) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const track = createTracker();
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
      canvas.width = Math.round(480 * w / Math.max(w, h));
      canvas.height = Math.round(480 * h / Math.max(w, h));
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
      const stage = video?.parentElement.querySelector('.osee-reticle-stage');
      const next = pickObject(data.detections, canvas.width, canvas.height);
      const visible = next && stage && !document.hidden && stage.clientHeight >= 112;
      setObject(track(visible ? { ...next, ...positionCard(next, video, stage) } : null));
      timer = setTimeout(capture, 220);
    }
    worker.addEventListener('message', receive);
    timer = setTimeout(() => {
      setObject(null);
      capture();
    }, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
      worker.removeEventListener('message', receive);
    };
  }, [worker, videoRef, zoom, paused, error]);

  if (paused) return null;
  if (error) return (
    <button type="button" className="osee-glass-pill osee-glass-pill--dark"
      onClick={() => { setWorker(null); setError(false); setRetry(n => n + 1); }}>
      Retry live detection
    </button>
  );
  return object && <ObjectInfo key={object.label} object={object} />;
}
