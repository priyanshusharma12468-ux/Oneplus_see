import {trackWorker} from '../performance/engine.js';

export function extractSafeHttpUrl(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();

  // Direct URL or bare domain match
  const urlMatch = trimmed.match(/(https?:\/\/[^\s"'<>]+|www\.[^\s"'<>]+)/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  try {
    const normalized = /^https?:\/\//i.test(candidate)
      ? candidate
      : /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(candidate)
      ? `https://${candidate}`
      : null;

    if (!normalized) return null;
    const parsed = new URL(normalized);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

async function loadImageElement(source) {
  if (typeof source === 'string') {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!source.startsWith('data:') && !source.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = source;
    });
  }

  const objectUrl = URL.createObjectURL(source);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function decodePasses(img,passes,signal){
  if(globalThis.Worker && globalThis.OffscreenCanvas && globalThis.createImageBitmap){
    let worker,bitmap,timer,cancel;
    try{
      bitmap=await createImageBitmap(img);
      if(signal?.aborted)return null;
      worker=trackWorker(new Worker(new URL('../performance/qr.worker.js',import.meta.url),{type:'module'}));
      return await new Promise((resolve,reject)=>{
        cancel=()=>resolve(null);
        timer=setTimeout(cancel,5000);
        signal?.addEventListener('abort',cancel,{once:true});
        worker.onerror=reject;
        worker.onmessage=e=>resolve(e.data);
        worker.postMessage({bitmap,passes},[bitmap]);
      });
    }catch{ /* Fall back to the same decoder on the main thread. */ }
    finally{
      if(cancel)signal?.removeEventListener('abort',cancel);
      clearTimeout(timer);worker?.terminate();bitmap?.close();
    }
  }
  const {tryJsQrOnRegion}=await import('../performance/qrPass.js');
  for(const args of passes){
    if(signal?.aborted)return null;
    const result=tryJsQrOnRegion(img,...args);
    if(result)return result;
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return null;
}

/**
 * Decodes QR codes / barcodes from a File or image URL using native BarcodeDetector
 * when available plus multi-pass jsQR (full frame, center crop, high-contrast).
 */
export async function decodeQrFromImage(source,signal) {
  if (!source) return null;

  try {
    const img = await loadImageElement(source);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return null;

    // 1. Try native BarcodeDetector first if supported
    if (typeof window !== 'undefined' && window.Capacitor?.getPlatform?.()!=='android' && !/; wv\)/.test(navigator.userAgent) && 'BarcodeDetector' in window) {
      try {
        const detector = new window.BarcodeDetector({
          formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'upc_a', 'aztec', 'data_matrix'],
        });
        const detected = await detector.detect(img);
        if (Array.isArray(detected) && detected[0]?.rawValue) {
          const rawValue = detected[0].rawValue.trim();
          return {
            rawValue,
            format: detected[0].format || 'qr_code',
            url: extractSafeHttpUrl(rawValue),
          };
        }
      } catch {
        // Fall through to jsQR
      }
    }

    // 2. Multi-pass jsQR: full image, center crop (common when pointing camera at a screen), high contrast
    const passes = [
      [0, 0, w, h, 1000, false],
      [Math.round(w * 0.15), Math.round(h * 0.1), Math.round(w * 0.7), Math.round(h * 0.7), 900, false],
      [0, 0, w, h, 900, true],
      [Math.round(w * 0.15), Math.round(h * 0.1), Math.round(w * 0.7), Math.round(h * 0.7), 900, true],
    ];

    const rawValue=(await decodePasses(img,passes,signal))?.trim();
    return rawValue?{rawValue,format:'qr_code',url:extractSafeHttpUrl(rawValue)}:null;
  } catch {
    return null;
  }
}
