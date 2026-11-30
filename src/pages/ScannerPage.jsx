import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Camera, CameraOff, FlipHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ImagePreview } from '../components/ImagePreview.jsx';
import { UploadArea } from '../components/UploadArea.jsx';
import { useCamera } from '../hooks/useCamera.js';
import { useImageUpload } from '../hooks/useImageUpload.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { scanService } from '../services/scanService.js';
import { pageVariants } from '../utils/motion.js';

const SCAN_MODES = [
  { id: 'auto', label: 'Auto Detect' },
  { id: 'vision', label: 'Object' },
  { id: 'ocr', label: 'Text / OCR' },
  { id: 'food', label: 'Food' },
  { id: 'product', label: 'Product Specs' },
];

export default function ScannerPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const { notify } = useNotifications();

  const {
    videoRef,
    isActive: cameraActive,
    isStarting: cameraStarting,
    error: cameraError,
    startCamera,
    stopCamera,
    switchCamera,
    capturePhoto,
  } = useCamera();

  const {
    file,
    previewUrl,
    error: uploadError,
    isDragging,
    selectFile,
    clearImage,
    handleInputChange,
    dragHandlers,
  } = useImageUpload();

  const [mode, setMode] = useState(searchParams.get('mode') || 'auto');
  const [prompt, setPrompt] = useState(searchParams.get('prompt') || '');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const abortControllerRef = useRef(null);

  useEffect(() => {
    if (searchParams.get('camera') === '1' && !previewUrl) {
      startCamera();
    }
    return () => abortControllerRef.current?.abort();
  }, [searchParams, previewUrl, startCamera]);

  const handleCapture = async () => {
    const captured = await capturePhoto();
    if (captured) {
      await selectFile(captured);
      notify({ title: 'Photo captured', type: 'success' });
    }
  };

  const handleRetake = () => {
    clearImage();
    setAnalysisError('');
    startCamera();
  };

  const handleRemove = () => {
    clearImage();
    setAnalysisError('');
  };

  const handleAnalyze = async () => {
    if (!file || analyzing) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setAnalyzing(true);
    setAnalysisError('');

    try {
      const result = await scanService.analyzeImage({
        file,
        prompt,
        mode,
        signal: controller.signal,
      });
      notify({ title: 'Analysis complete', message: result.title, type: 'success' });
      navigate(`/results/${result.scanId}`, { state: { scan: result } });
    } catch (err) {
      if (err.code !== 'ABORTED') {
        setAnalysisError(err.message || 'Image analysis failed.');
        notify({ title: 'Analysis failed', message: err.message, type: 'error' });
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setAnalyzing(false);
    }
  };

  const handleCancelAnalysis = () => {
    abortControllerRef.current?.abort();
  };

  return (
    <motion.div
      className="page-stack"
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      <header className="page-header">
        <h1 className="page-title">Visual Scanner</h1>
        <p className="page-subtitle">
          Capture a frame or drop an image for Gemini-based analysis.
        </p>
      </header>

      {/* Mode chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="group" aria-label="Scan mode">
        {SCAN_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setMode(item.id)}
            className={`btn ${mode === item.id ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minHeight: 36, padding: '0 14px', fontSize: 13 }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Camera or Preview Stage */}
      {previewUrl ? (
        <ImagePreview
          src={previewUrl}
          scanning={analyzing}
          onRetake={handleRetake}
          onRemove={handleRemove}
        />
      ) : (
        <div className="scanner-stage">
          <video
            ref={videoRef}
            className="scanner-video"
            playsInline
            muted
            autoPlay
            style={{ display: cameraActive ? 'block' : 'none' }}
          />
          <div className="scanner-corner tl" />
          <div className="scanner-corner tr" />
          <div className="scanner-corner bl" />
          <div className="scanner-corner br" />

          {!cameraActive && (
            <div
              style={{
                padding: 24,
                textAlign: 'center',
                color: '#f3f4f6',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
                maxWidth: 340,
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '9999px',
                  background: 'rgba(255,255,255,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {cameraError ? <CameraOff size={22} /> : <Camera size={22} />}
              </div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                {cameraError || 'Enable live camera preview or upload an image below'}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => startCamera()}
                disabled={cameraStarting}
              >
                <Camera size={16} />
                <span>{cameraStarting ? 'Starting camera...' : 'Open Camera'}</span>
              </button>
            </div>
          )}

          {cameraActive && (
            <div
              style={{
                position: 'absolute',
                bottom: 18,
                left: 0,
                right: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 16,
              }}
            >
              <button
                type="button"
                onClick={switchCamera}
                className="btn btn-secondary btn-icon"
                aria-label="Switch camera"
              >
                <FlipHorizontal size={18} />
              </button>

              <button
                type="button"
                onClick={handleCapture}
                aria-label="Capture photo"
                style={{
                  width: 62,
                  height: 62,
                  borderRadius: '9999px',
                  background: '#ffffff',
                  border: '4px solid rgba(255,255,255,0.38)',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
                }}
              />

              <button
                type="button"
                onClick={stopCamera}
                className="btn btn-secondary btn-icon"
                aria-label="Stop camera"
              >
                <X size={18} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Upload / Drag-and-Drop */}
      {!previewUrl && (
        <UploadArea
          onFileInputChange={handleInputChange}
          dragHandlers={dragHandlers}
          isDragging={isDragging}
          error={uploadError}
          disabled={analyzing}
        />
      )}

      {/* Optional Prompt + Analyze Controls */}
      {previewUrl && (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label htmlFor="scan-prompt-input" style={{ fontSize: 13, fontWeight: 600 }}>
            Focus question (optional)
          </label>
          <input
            id="scan-prompt-input"
            type="text"
            className="input-field"
            placeholder="e.g. Extract the serial number, estimate calories, or identify this plant"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={analyzing}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
            {analyzing ? (
              <button type="button" className="btn btn-secondary" onClick={handleCancelAnalysis}>
                Cancel
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={handleAnalyze}>
                <Sparkles size={16} />
                <span>Analyze with Gemini</span>
              </button>
            )}
          </div>
        </div>
      )}

      {analysisError && (
        <div
          role="alert"
          className="card"
          style={{
            padding: 16,
            borderColor: 'rgba(220, 38, 38, 0.35)',
            background: 'var(--accent-danger-soft)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
          }}
        >
          <AlertCircle size={18} color="var(--accent-danger)" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>{analysisError}</div>
        </div>
      )}

    </motion.div>
  );
}
