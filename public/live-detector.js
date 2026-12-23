// Classic worker: MediaPipe loads its WASM glue through importScripts.
let detector, sample, previous, cached, lastRun = -Infinity, session;
// Compare against the last inference, so small movements accumulate. Refresh
// periodically even when only a tiny label in the viewfinder changed.
function unchanged(data) {
  if (!self.OffscreenCanvas) return false;
  sample ??= new OffscreenCanvas(24,24).getContext('2d',{willReadFrequently:true});
  if (!sample) return false;
  sample.drawImage(data.frame,0,0,24,24);
  const pixels = sample.getImageData(0,0,24,24).data;
  if (previous && cached && session === data.session && data.time-lastRun < 1800) {
    let diff=0;
    for (let i=0;i<pixels.length;i+=4) {
      const delta = Math.abs(pixels[i+1]-previous[i+1]);
      if (delta>45) { diff=Infinity; break; }
      diff+=delta;
    }
    if (diff < 24*24*3) return true;
  }
  previous=pixels;
  session=data.session;
  lastRun=data.time;
  return false;
}
self.onmessage = async ({ data }) => {
  try {
    if (data.runtime) {
      const { FilesetResolver, ObjectDetector } = await import(data.runtime);
      const files = await FilesetResolver.isSimdSupported() ? data.simd : data.scalar;
      detector = await ObjectDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/efficientdet_lite0.tflite' },
        runningMode: 'VIDEO',
        scoreThreshold: 0.48,
        maxResults: 6,
      });
      self.postMessage({ ready: true });
      return;
    }
    if (!unchanged(data)) cached = detector.detectForVideo(data.frame, data.time).detections;
    const detections = cached;
    self.postMessage({ detections, session: data.session });
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    data.frame?.close();
  }
};
