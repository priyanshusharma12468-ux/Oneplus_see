// Classic worker: MediaPipe loads its WASM glue through importScripts.
let detector;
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
    const { detections } = detector.detectForVideo(data.frame, data.time);
    self.postMessage({ detections, session: data.session });
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    data.frame?.close();
  }
};
