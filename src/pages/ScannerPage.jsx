import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  Crop,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatedOseeSparkle } from '../components/AnimatedOseeSparkle.jsx';
import { GeminiEdgeGlow } from '../components/GeminiEdgeGlow.jsx';
import { ImageRegionSelector } from '../components/ImageRegionSelector.jsx';
import { useCamera } from '../hooks/useCamera.js';
import { useImageUpload } from '../hooks/useImageUpload.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { scanService } from '../services/scanService.js';
import { triggerFeedback } from '../utils/feedback.js';
import { optimizeImageForUpload, validateImageFile } from '../utils/imageOptimizer.js';
import { upsertLocalScan } from '../utils/localScans.js';
import { MOTION_EASE } from '../utils/motion.js';
import { loadUserPreferences } from '../utils/preferences.js';
import { decodeQrFromImage } from '../utils/qrDecoder.js';

const glassSpring = { type: 'spring', stiffness: 420, damping: 31 };

function trackLight(event) {
  const button = event.target.closest('button:enabled');
  if (!button || !event.isPrimary) return;
  const bounds = button.getBoundingClientRect();
  button.style.setProperty('--light-x', (event.clientX - bounds.left) + 'px');
  button.style.setProperty('--light-y', (event.clientY - bounds.top) + 'px');
}

const OSEE_MODES = [
  {
    id: 'auto',
    label: 'Auto detect',
    backendMode: 'auto',
    defaultPrompt: '',
    icon: Sparkles,
    badgeBg: 'linear-gradient(135deg, #60a5fa, #2563eb)',
  },
  {
    id: 'compare',
    label: 'Compare',
    backendMode: 'compare',
    defaultPrompt: '',
    icon: ArrowLeftRight,
    badgeBg: 'linear-gradient(135deg, #a78bfa, #ec4899)',
  },
];

export default function ScannerPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const modeHighlight = (
    <motion.span aria-hidden="true" className="osee-selection"
      layoutId={prefersReducedMotion ? undefined : 'capture-selection'}
      transition={glassSpring} />
  );
  const { notify } = useNotifications();
  const fileInputRef = useRef(null);
  const nativeCameraInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const scanInFlightRef = useRef(false);

  const {
    videoRef,
    isActive: cameraActive,
    isStarting: cameraStarting,
    error: cameraError,
    zoom,
    minZoom,
    maxZoom,
    digitalZoomScale,
    torchSupported,
    torchOn,
    screenLightOn,
    applyZoom,
    toggleTorch,
    startCamera,
    stopCamera,
    switchCamera,
    capturePhoto,
  } = useCamera();
  const pinchStateRef = useRef({ active: false, startDist: 0, startZoom: 1 });
  const pipVideoRef = useRef(null);
  const [isPinching, setIsPinching] = useState(false);
  const [pipExpanded, setPipExpanded] = useState(true);

  const [initialPrefs] = useState(() => loadUserPreferences());
  const requestedMode = searchParams.get('mode') || initialPrefs.defaultMode;
  const [mode, setMode] = useState(requestedMode === 'compare' ? 'compare' : 'auto');
  const [compareLayout, setCompareLayout] = useState('single');
  const [compareSlots, setCompareSlots] = useState({
    A: { file: null, url: null },
    B: { file: null, url: null },
  });
  const [activeCompareSlot, setActiveCompareSlot] = useState('A');
  const compareSlotInputRef = useRef(null);
  const uploadTargetSlotRef = useRef('A');
  const [prompt, setPrompt] = useState(searchParams.get('prompt') || '');
  const [showPromptBar, setShowPromptBar] = useState(Boolean(searchParams.get('prompt')));
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [hdrOn, setHdrOn] = useState(true);
  const [frameRatio, setFrameRatio] = useState('4:3');
  const [captureLook, setCaptureLook] = useState(searchParams.get('prompt') ? 'live' : 'photo');
  const [cropBeforeScan, setCropBeforeScan] = useState(Boolean(initialPrefs.defaultCropBeforeScan));
  const [cropperOpen, setCropperOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stageLabel, setStageLabel] = useState('Understanding image...');
  const [analysisError, setAnalysisError] = useState('');

  const handleZoomChange = useCallback(
    (nextZoomVal) => {
      applyZoom(nextZoomVal);
      triggerFeedback('zoom');
      setModeMenuOpen(false);
    },
    [applyZoom]
  );

  const modeRef = useRef(mode);
  const compareLayoutRef = useRef(compareLayout);
  const promptRef = useRef(prompt);
  const cropBeforeScanRef = useRef(cropBeforeScan);
  useEffect(() => {
    modeRef.current = mode;
    compareLayoutRef.current = compareLayout;
    promptRef.current = prompt;
    cropBeforeScanRef.current = cropBeforeScan;
  }, [mode, compareLayout, prompt, cropBeforeScan]);

  const compareSlotsRef = useRef(compareSlots);
  useEffect(() => {
    compareSlotsRef.current = compareSlots;
  }, [compareSlots]);

  useEffect(() => {
    return () => {
      if (compareSlotsRef.current.A.url) URL.revokeObjectURL(compareSlotsRef.current.A.url);
      if (compareSlotsRef.current.B.url) URL.revokeObjectURL(compareSlotsRef.current.B.url);
    };
  }, []);

  const clearCompareSlots = useCallback(() => {
    setCompareSlots((prev) => {
      if (prev.A.url) URL.revokeObjectURL(prev.A.url);
      if (prev.B.url) URL.revokeObjectURL(prev.B.url);
      return { A: { file: null, url: null }, B: { file: null, url: null } };
    });
    setActiveCompareSlot('A');
  }, []);

  const assignCompareSlot = useCallback(async (slot, candidateFile) => {
    if (!candidateFile) return false;
    const validation = validateImageFile(candidateFile);
    if (!validation.valid) {
      setAnalysisError(validation.error);
      return false;
    }
    const optimized = await optimizeImageForUpload(candidateFile);
    const nextUrl = URL.createObjectURL(optimized);
    setAnalysisError('');
    setCompareSlots((prev) => {
      if (prev[slot]?.url) URL.revokeObjectURL(prev[slot].url);
      const updated = {
        ...prev,
        [slot]: { file: optimized, url: nextUrl },
      };
      if (slot === 'A' && !updated.B.file) {
        setActiveCompareSlot('B');
      } else if (slot === 'B' && !updated.A.file) {
        setActiveCompareSlot('A');
      }
      return updated;
    });
    return true;
  }, []);

  const runAnalysisOnFile = useCallback(
    async (targetFile, secondTargetFile = null) => {
      if (!targetFile || scanInFlightRef.current) return;
      scanInFlightRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const selectedModeConfig =
        OSEE_MODES.find((m) => m.id === modeRef.current) || OSEE_MODES[0];

      let effectivePrompt = promptRef.current.trim() || selectedModeConfig.defaultPrompt || '';
      if (initialPrefs.responseDetailLevel === 'detailed' && modeRef.current !== 'compare') {
        effectivePrompt = effectivePrompt
          ? `${effectivePrompt} Provide thorough practical details and rich attributes.`
          : 'Provide thorough practical insights, specifications, and 5-6 detailed attribute boxes.';
      }

      setAnalyzing(true);
      setStageLabel(
        modeRef.current === 'compare' ? 'Comparing both items...' : 'Understanding image...'
      );
      setAnalysisError('');
      setModeMenuOpen(false);
      stopCamera();

      try {
        const isCompare = modeRef.current === 'compare';
        const qrPromise =
          !isCompare && !secondTargetFile
            ? decodeQrFromImage(targetFile).catch(() => null)
            : Promise.resolve(null);
        const analysisPromise = scanService.analyzeImage({
          file: targetFile,
          secondFile: secondTargetFile,
          prompt: effectivePrompt,
          mode: selectedModeConfig.backendMode,
          compareLayout: isCompare ? compareLayoutRef.current : 'single',
          signal: controller.signal,
          onStage: (evt) => {
            if (evt?.message) {
              setStageLabel(evt.message);
            } else if (evt?.stage) {
              setStageLabel(`${evt.stage}...`);
            }
          },
        });

        const [qrInfo, result] = await Promise.all([qrPromise, analysisPromise]);
        const enrichedResult = {
          ...result,
          category: qrInfo ? 'code' : result.category,
          detectedQr: qrInfo || null,
        };
        upsertLocalScan(enrichedResult);
        triggerFeedback('success');
        navigate(`/results/${result.scanId}`, { state: { scan: enrichedResult } });
      } catch (err) {
        if (err.code !== 'ABORTED') {
          const message = err.message || 'Image analysis failed.';
          setAnalysisError(message);
          notify({ title: 'Analysis failed', message, type: 'error' });
        }
      } finally {
        scanInFlightRef.current = false;
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setAnalyzing(false);
      }
    },
    [initialPrefs.responseDetailLevel, navigate, notify, stopCamera]
  );

  const {
    file,
    previewUrl,
    error: uploadError,
    isDragging,
    selectFile,
    clearImage,
    handleInputChange,
    dragHandlers,
  } = useImageUpload({
    onFileReady: (readyFile) => {
      stopCamera();
      if (cropBeforeScanRef.current) {
        setCropperOpen(true);
        return;
      }
      if (initialPrefs.autoScanUpload) {
        runAnalysisOnFile(readyFile);
      }
    },
  });

  useEffect(() => {
    if (searchParams.get('upload') === '1') {
      fileInputRef.current?.click();
    } else if (
      initialPrefs.autoStartCamera &&
      !previewUrl &&
      navigator?.mediaDevices?.getUserMedia
    ) {
      startCamera();
    }
    return () => {
      abortControllerRef.current?.abort();
      stopCamera();
    };
  }, [searchParams, previewUrl, startCamera, stopCamera, initialPrefs.autoStartCamera]);

  const isTwoFrameCompare = mode === 'compare' && compareLayout === 'two';
  const bothCompareSlotsReady = Boolean(compareSlots.A.file && compareSlots.B.file);
  const anyCompareSlotsFilled = Boolean(compareSlots.A.url || compareSlots.B.url);
  const showTelephotoPip = cameraActive && !previewUrl && !analyzing && zoom > 2;

  useEffect(() => {
    const pipEl = pipVideoRef.current;
    const mainEl = videoRef.current;
    if (!showTelephotoPip || !pipEl || !mainEl?.srcObject) {
      if (pipEl && pipEl.srcObject) {
        pipEl.srcObject = null;
      }
      return;
    }
    if (pipEl.srcObject !== mainEl.srcObject) {
      pipEl.srcObject = mainEl.srcObject;
    }
    pipEl.play?.().catch(() => {});
  }, [showTelephotoPip, videoRef]);

  const handleShutterPress = async () => {
    if (analyzing) return;
    if (isTwoFrameCompare) {
      if (bothCompareSlotsReady) {
        await runAnalysisOnFile(compareSlots.A.file, compareSlots.B.file);
        return;
      }
      if (cameraActive) {
        triggerFeedback('shutter');
        const captured = await capturePhoto();
        if (captured) {
          await assignCompareSlot(activeCompareSlot, captured);
        }
        return;
      }
      const started = await startCamera(undefined, null, { immediate: true });
      if (!started) {
        uploadTargetSlotRef.current = activeCompareSlot;
        compareSlotInputRef.current?.click();
      }
      return;
    }

    if (file) {
      await runAnalysisOnFile(file);
      return;
    }
    if (cameraActive) {
      triggerFeedback('shutter');
      const captured = await capturePhoto();
      if (captured) {
        const optimized = await selectFile(captured);
        if (optimized) {
          if (cropBeforeScanRef.current || !initialPrefs.autoScanUpload) {
            if (cropBeforeScanRef.current) {
              setCropperOpen(true);
            }
            return;
          }
          await runAnalysisOnFile(optimized);
        }
      }
      return;
    }
    const started = await startCamera(undefined, null, { immediate: true });
    if (!started) {
      nativeCameraInputRef.current?.click();
    }
  };

  const handleAskSubmit = async (e) => {
    e?.preventDefault();
    if (analyzing) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      setShowPromptBar(false);
      return;
    }

    if (isTwoFrameCompare && bothCompareSlotsReady) {
      await runAnalysisOnFile(compareSlots.A.file, compareSlots.B.file);
      return;
    }
    if (file) {
      await runAnalysisOnFile(file);
      return;
    }
    if (cameraActive && !isTwoFrameCompare) {
      triggerFeedback('shutter');
      const captured = await capturePhoto();
      if (captured) {
        const optimized = await selectFile(captured);
        if (optimized) {
          await runAnalysisOnFile(optimized);
          return;
        }
      }
    }
    setShowPromptBar(false);
    navigate(`/chat?q=${encodeURIComponent(trimmed)}&auto=1`);
  };

  const handleTopLeftAction = () => {
    if (analyzing) {
      abortControllerRef.current?.abort();
      clearImage();
      clearCompareSlots();
      startCamera();
      return;
    }
    if (isTwoFrameCompare && anyCompareSlotsFilled) {
      clearCompareSlots();
      setAnalysisError('');
      startCamera();
      return;
    }
    if (previewUrl) {
      clearImage();
      setAnalysisError('');
      startCamera();
      return;
    }
    navigate('/history');
  };

  const handleTriggerGalleryUpload = (explicitSlot = null) => {
    if (isTwoFrameCompare) {
      uploadTargetSlotRef.current = explicitSlot || activeCompareSlot;
      compareSlotInputRef.current?.click();
      return;
    }
    fileInputRef.current?.click();
  };

  return (
    <div className="osee-desktop-stage">
      <div className="osee-mobile-viewport" {...dragHandlers} onPointerDownCapture={trackLight} onPointerMoveCapture={trackLight} aria-label="OSee Visual Scanner">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={handleInputChange}
          style={{ display: 'none' }}
          aria-label="Choose image from gallery"
        />
        <input
          ref={compareSlotInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={async (e) => {
            const selected = e.target.files?.[0];
            e.target.value = '';
            if (!selected) return;
            await assignCompareSlot(uploadTargetSlotRef.current, selected);
          }}
          style={{ display: 'none' }}
          aria-label="Upload photo for comparison item"
        />
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          style={{ display: 'none' }}
          aria-label="Take photo with device camera"
        />

        {/* Full-Bleed Camera Feed or Selected Photo */}
        <video
          ref={videoRef}
          className="osee-camera-feed"
          playsInline
          muted
          autoPlay
          style={{
            display: cameraActive && !previewUrl ? 'block' : 'none',
            transform: digitalZoomScale !== 1 ? `scale(${digitalZoomScale})` : undefined,
            transformOrigin: 'center center',
            willChange: 'transform',
            transition: isPinching || prefersReducedMotion ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
            filter: hdrOn ? 'contrast(1.06) saturate(1.14) brightness(1.03)' : undefined,
          }}
        />

        {cameraActive && !previewUrl && screenLightOn && (
          <div className="osee-screen-flash-fill" aria-hidden="true" />
        )}

        {previewUrl && (
          <img
            src={previewUrl}
            alt="Selected scan target"
            className="osee-camera-feed"
            style={{ objectFit: 'contain', background: '#0c0e13' }}
          />
        )}

        {!cameraActive && !previewUrl && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(ellipse at 95% 68%, #29607a52, transparent 55%), radial-gradient(ellipse at 5% 20%, #6258bc55, transparent 58%), #10121e',
            }}
          />
        )}

        {/* Camera chrome: flash, AI, aspect, settings, and HDR */}
        <div className="osee-camera-topbar osee-camera-topbar--look">
          {(analyzing || previewUrl || (isTwoFrameCompare && anyCompareSlotsFilled)) && (
            <button
              type="button"
              className="osee-cam-chip osee-cam-chip--edge"
              onClick={handleTopLeftAction}
            >
              {analyzing ? 'Cancel' : isTwoFrameCompare ? 'Reset' : 'Retake'}
            </button>
          )}

          <div className="osee-cam-cluster">
            <button
              type="button"
              className={`osee-cam-iconbtn ${torchOn || screenLightOn ? 'is-on' : ''}`}
              onClick={async () => {
                if (!cameraActive) {
                  await startCamera(undefined, null, { immediate: true });
                }
                await toggleTorch();
              }}
              aria-pressed={torchOn || screenLightOn}
              aria-label="Toggle flash"
              title={torchSupported ? 'Flash' : 'Screen fill light'}
            >
              <Zap size={18} strokeWidth={2.4} />
            </button>

            <button
              type="button"
              className="osee-cam-chip osee-cam-chip--ai"
              onClick={() => {
                setModeMenuOpen((v) => !v);
                setToolsOpen(false);
              }}
              aria-expanded={modeMenuOpen}
              aria-label="AI scan mode"
            >
              AI
            </button>

            <button
              type="button"
              className="osee-cam-chip"
              onClick={() => setFrameRatio((ratio) => (ratio === '4:3' ? '16:9' : '4:3'))}
              aria-label={`Frame ratio ${frameRatio}`}
            >
              {frameRatio}
            </button>

            <button
              type="button"
              className="osee-cam-iconbtn"
              onClick={() => {
                setToolsOpen((v) => !v);
                setModeMenuOpen(false);
              }}
              aria-expanded={toolsOpen}
              aria-label="Camera tools"
            >
              <Settings size={18} />
            </button>
          </div>

          <AnimatePresence>
            {modeMenuOpen && (
              <motion.div
                className="osee-cam-popover"
                initial={prefersReducedMotion ? false : { opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6, scale: 0.96 }}
                transition={prefersReducedMotion ? { duration: 0 } : glassSpring}
              >
                {OSEE_MODES.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === mode;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMode(item.id);
                        setModeMenuOpen(false);
                        setAnalysisError('');
                        if (item.id === 'auto') setCaptureLook('photo');
                      }}
                      className={`osee-cam-popover-item ${active ? 'is-active' : ''}`}
                    >
                      <span className="osee-mode-thumb" style={{ background: item.badgeBg }}>
                        <Icon size={13} />
                      </span>
                      <span style={{ flex: 1 }}>{item.label}</span>
                      {active && <span className="osee-cam-popover-dot" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {toolsOpen && (
              <motion.div
                className="osee-cam-popover osee-cam-popover--right"
                initial={prefersReducedMotion ? false : { opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6, scale: 0.96 }}
                transition={prefersReducedMotion ? { duration: 0 } : glassSpring}
              >
                <button
                  type="button"
                  className="osee-cam-popover-item"
                  onClick={() => {
                    setToolsOpen(false);
                    navigate('/history');
                  }}
                >
                  <Clock size={15} />
                  <span>History</span>
                </button>
                {!isTwoFrameCompare && (
                  <button
                    type="button"
                    className="osee-cam-popover-item"
                    onClick={() => {
                      setToolsOpen(false);
                      if (previewUrl) {
                        setCropperOpen(true);
                      } else {
                        setCropBeforeScan((v) => !v);
                      }
                    }}
                  >
                    <Crop size={15} />
                    <span>{previewUrl ? 'Select part' : cropBeforeScan ? 'Crop on' : 'Crop'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="osee-cam-popover-item"
                  onClick={() => {
                    setToolsOpen(false);
                    setCaptureLook('live');
                    setShowPromptBar(true);
                  }}
                >
                  <Sparkles size={15} />
                  <span>{prompt ? 'Focus set' : 'Ask'}</span>
                </button>
                <button
                  type="button"
                  className="osee-cam-popover-item"
                  onClick={() => {
                    setToolsOpen(false);
                    navigate('/profile');
                  }}
                >
                  <Settings size={15} />
                  <span>Settings</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="osee-hdr-row" inert={modeMenuOpen || toolsOpen}>
          <button
            type="button"
            className={`osee-hdr-pill ${hdrOn ? 'is-on' : ''}`}
            onClick={() => setHdrOn((v) => !v)}
            aria-pressed={hdrOn}
          >
            <Sun size={14} />
            <span>{hdrOn ? 'HDR On' : 'HDR Off'}</span>
          </button>
        </div>

        {/* Mobile-First Ask Bar */}
        <AnimatePresence>
          {showPromptBar && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, height: 0, scale: 0.92 }}
              animate={{ opacity: 1, height: 'auto', scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0, scale: 0.92 }}
              transition={prefersReducedMotion ? { duration: 0 } : glassSpring}
              style={{ position: 'relative', zIndex: 14, padding: '0 16px', display: 'flow-root' }}
            >
              <form
                onSubmit={handleAskSubmit}
                style={{
                  marginTop: 10,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 6px',
                  borderRadius: 9999,
                  background: 'rgba(22, 24, 30, 0.82)',
                  backdropFilter: 'blur(22px)',
                  WebkitBackdropFilter: 'blur(22px)',
                  border: '1px solid rgba(255, 255, 255, 0.24)',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowPromptBar(false);
                    setCaptureLook('photo');
                  }}
                  aria-label="Close Ask bar"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9999,
                    background: 'rgba(255, 255, 255, 0.12)',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ArrowLeft size={15} />
                </button>

                <input
                  type="text"
                  enterKeyHint="send"
                  autoFocus
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    cameraActive || previewUrl
                      ? 'Ask about what you are scanning...'
                      : 'Ask OSee AI anything...'
                  }
                  disabled={analyzing}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: '#ffffff',
                    fontSize: 14,
                    paddingInline: 4,
                  }}
                />

                {prompt && (
                  <button
                    type="button"
                    onClick={() => setPrompt('')}
                    aria-label="Clear prompt"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 9999,
                      color: 'rgba(255, 255, 255, 0.7)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <X size={14} />
                  </button>
                )}

                <button
                  type="submit"
                  disabled={analyzing || !prompt.trim()}
                  aria-label={cameraActive || previewUrl ? 'Scan with question' : 'Send question'}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9999,
                    background: prompt.trim() ? '#ffffff' : 'rgba(255, 255, 255, 0.2)',
                    color: prompt.trim() ? '#111827' : 'rgba(255, 255, 255, 0.5)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ArrowUp size={16} strokeWidth={2.4} />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center Reticle Viewfinder (supports two-finger pinch, double-tap & wheel zoom) */}
        <div
          className="osee-reticle-stage"
          onDoubleClick={() => {
            if (!cameraActive || previewUrl || analyzing) return;
            const nextZoom = Math.abs(zoom - 1) < 0.25 ? Math.min(2, maxZoom) : 1;
            handleZoomChange(nextZoom);
          }}
          onWheel={(e) => {
            if (!cameraActive || previewUrl || analyzing) return;
            const delta = e.deltaY < 0 ? 0.25 : -0.25;
            handleZoomChange(zoom + delta);
          }}
          onTouchStart={(e) => {
            if (!cameraActive || previewUrl || e.touches.length !== 2) return;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            setIsPinching(true);
            setModeMenuOpen(false);
            pinchStateRef.current = {
              active: true,
              startDist: Math.hypot(dx, dy) || 1,
              startZoom: zoom,
            };
          }}
          onTouchMove={(e) => {
            if (!pinchStateRef.current.active || e.touches.length !== 2) return;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            const ratio = dist / pinchStateRef.current.startDist;
            handleZoomChange(pinchStateRef.current.startZoom * ratio);
          }}
          onTouchEnd={() => {
            pinchStateRef.current.active = false;
            setIsPinching(false);
          }}
          onTouchCancel={() => {
            pinchStateRef.current.active = false;
            setIsPinching(false);
          }}
        >
          <div className="osee-reticle-corner tl" />
          <div className="osee-reticle-corner tr" />
          <div className="osee-reticle-corner bl" />
          <div className="osee-reticle-corner br" />

          {mode === 'compare' && compareLayout === 'single' && !previewUrl && !analyzing && (
            <div className="osee-compare-split-guide" aria-hidden="true">
              <span>Item A</span>
              <span className="osee-compare-split-line" />
              <span>Item B</span>
            </div>
          )}

          {cameraActive && !previewUrl && !analyzing && (
            <div className="osee-zoom-stack" aria-label="Camera zoom">
              {[1, 2]
                .filter((preset) => preset >= minZoom - 0.05 && preset <= maxZoom + 0.05)
                .map((preset) => {
                  const isSelected = Math.abs(zoom - preset) < 0.22;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-feedback="custom"
                      className={`osee-zoom-dot ${isSelected ? 'active' : ''}`}
                      onClick={() => handleZoomChange(preset)}
                      aria-label={`${preset}x zoom`}
                      aria-pressed={isSelected}
                    >
                      {isSelected && (
                        <motion.span aria-hidden="true" className="osee-selection"
                          layoutId={prefersReducedMotion ? undefined : 'zoom-selection'}
                          transition={glassSpring} />
                      )}
                      {preset}x
                    </button>
                  );
                })}
            </div>
          )}

          {analyzing && (
            <div style={{ zIndex: 12, pointerEvents: 'none' }}>
              <AnimatedOseeSparkle size={50} label={stageLabel} />
            </div>
          )}

          {!cameraActive && !previewUrl && !analyzing && (
            <div
              style={{
                padding: 22,
                textAlign: 'center',
                color: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
                maxWidth: 280,
              }}
            >
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 9999,
                  background: isDragging ? 'rgba(96, 165, 250, 0.35)' : 'rgba(255, 255, 255, 0.14)',
                  backdropFilter: 'blur(12px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255,255,255,0.2)',
                }}
              >
                <Camera size={24} />
              </div>
              <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.86)', lineHeight: 1.45 }}>
                {cameraError ||
                  uploadError ||
                  (isDragging
                    ? 'Drop photo here to scan with Gemini'
                    : 'Choose a photo or enable camera to scan')}
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="osee-glass-pill osee-glass-pill--dark"
                  onClick={async () => {
                    const ok = await startCamera(undefined, null, { immediate: true });
                    if (!ok) {
                      nativeCameraInputRef.current?.click();
                    }
                  }}
                  disabled={cameraStarting}
                  style={{ fontSize: 13 }}
                >
                  <Camera size={14} />
                  <span>{cameraStarting ? 'Starting...' : 'Camera'}</span>
                </button>
                <button
                  type="button"
                  className="osee-glass-pill"
                  onClick={() => handleTriggerGalleryUpload()}
                  style={{ fontSize: 13, background: 'rgba(255, 255, 255, 0.92)', color: '#111827' }}
                >
                  <ImageIcon size={14} />
                  <span>{isTwoFrameCompare ? `Upload ${activeCompareSlot}` : 'Choose Photo'}</span>
                </button>
              </div>
            </div>
          )}

          {analysisError && !analyzing && (
            <div
              role="alert"
              style={{
                position: 'absolute',
                bottom: 12,
                left: 12,
                right: 12,
                padding: '10px 14px',
                borderRadius: 14,
                background: 'rgba(220, 38, 38, 0.9)',
                color: '#ffffff',
                fontSize: 12.5,
                textAlign: 'center',
                backdropFilter: 'blur(12px)',
              }}
            >
              {analysisError}
            </div>
          )}
        </div>

        {/* Bottom Action Controls */}
        <div className="osee-camera-bottom osee-camera-bottom--look">
          {/* >2x Live Telephoto PIP Mini-Viewfinder Capsule */}
          <AnimatePresence>
            {showTelephotoPip && (
              <motion.div
                className="osee-zoom-pip-pill"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.94 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                aria-label={`Live telephoto preview at ${zoom.toFixed(1)}x`}
              >
                <div className="osee-zoom-pip-frame">
                  <video
                    ref={pipVideoRef}
                    className="osee-zoom-pip-video"
                    autoPlay
                    playsInline
                    muted
                  />
                  <span
                    className="osee-zoom-pip-reticle"
                    style={{
                      width: `${Math.max(20, Math.min(92, (1 / zoom) * 100))}%`,
                      height: `${Math.max(20, Math.min(92, (1 / zoom) * 100))}%`,
                    }}
                    aria-hidden="true"
                  />
                </div>

                <button
                  type="button"
                  data-feedback="custom"
                  className="osee-zoom-pip-readout"
                  onClick={() => handleZoomChange(1)}
                  title="Tap to reset zoom to 1×"
                >
                  {zoom.toFixed(1)}×
                </button>

                <button
                  type="button"
                  className="osee-zoom-pip-chevron"
                  onClick={() => setPipExpanded((v) => !v)}
                  aria-label={pipExpanded ? 'Hide zoom presets' : 'Show zoom presets'}
                  aria-expanded={pipExpanded}
                >
                  {pipExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* When single photo is captured/chosen: Select Part + Scan / Compare Photo */}
          {previewUrl && !isTwoFrameCompare && !analyzing && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="osee-glass-pill osee-glass-pill--dark"
                onClick={() => setCropperOpen(true)}
                style={{ fontSize: 13, padding: '0 14px' }}
              >
                <Crop size={14} />
                <span>Select specific part</span>
              </button>
              <button
                type="button"
                className="osee-glass-pill"
                onClick={() => runAnalysisOnFile(file)}
                style={{
                  fontSize: 13,
                  padding: '0 15px',
                  background: '#ffffff',
                  color: '#111827',
                  fontWeight: 650,
                }}
              >
                {mode === 'compare' ? <ArrowLeftRight size={14} /> : <Sparkles size={14} />}
                <span>{mode === 'compare' ? 'Compare both items' : 'Scan full photo'}</span>
              </button>
            </div>
          )}

          {/* Two-Frame Compare Dual Slot Bar (Capture or Upload A + B) */}
          {isTwoFrameCompare && !analyzing && (
            <div className="osee-compare-slots-wrap">
              <div className="osee-compare-slots">
                {(['A', 'B']).map((slotKey) => {
                  const slotData = compareSlots[slotKey];
                  const isActive = activeCompareSlot === slotKey;
                  return (
                    <div
                      key={slotKey}
                      className={`osee-compare-slot ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveCompareSlot(slotKey)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveCompareSlot(slotKey);
                        }
                      }}
                    >
                      {slotData.url ? (
                        <>
                          <img src={slotData.url} alt={`Compare item ${slotKey}`} className="osee-compare-slot-img" />
                          <span className="osee-compare-slot-tag">{slotKey}</span>
                          <button
                            type="button"
                            className="osee-compare-slot-clear"
                            aria-label={`Remove item ${slotKey} photo`}
                            onClick={(e) => {
                              e.stopPropagation();
                              URL.revokeObjectURL(slotData.url);
                              setCompareSlots((prev) => ({
                                ...prev,
                                [slotKey]: { file: null, url: null },
                              }));
                              setActiveCompareSlot(slotKey);
                            }}
                          >
                            <X size={11} />
                          </button>
                        </>
                      ) : (
                        <div className="osee-compare-slot-empty">
                          <span className="osee-compare-slot-tag">{slotKey}</span>
                          <span style={{ fontSize: 11.5, fontWeight: 600 }}>Item {slotKey}</span>
                          <button
                            type="button"
                            className="osee-compare-slot-upload"
                            aria-label={`Upload photo for item ${slotKey}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTriggerGalleryUpload(slotKey);
                            }}
                          >
                            <Upload size={11} />
                            <span>Upload</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {bothCompareSlotsReady && (
                <button
                  type="button"
                  className="osee-glass-pill"
                  onClick={() => runAnalysisOnFile(compareSlots.A.file, compareSlots.B.file)}
                  style={{
                    fontSize: 13,
                    padding: '0 16px',
                    background: '#ffffff',
                    color: '#111827',
                    fontWeight: 700,
                  }}
                >
                  <ArrowLeftRight size={14} />
                  <span>Compare Item A &amp; B</span>
                </button>
              )}
            </div>
          )}

          {/* Compare Layout Switcher: Single Frame vs Two Frame */}
          {mode === 'compare' && !analyzing && (
            <div className="osee-compare-layout-switch" role="group" aria-label="Compare frame mode">
              {[
                { id: 'single', label: 'Single Frame' },
                { id: 'two', label: 'Two Frame' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`osee-compare-layout-btn ${compareLayout === opt.id ? 'active' : ''}`}
                  onClick={() => {
                    setCompareLayout(opt.id);
                    setAnalysisError('');
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div className="osee-capture-modes" role="tablist" aria-label="Capture mode">
            <button
              type="button"
              role="tab"
              aria-selected={captureLook === 'photo'}
              className={`osee-capture-mode ${captureLook === 'photo' ? 'active' : ''}`}
              onClick={() => {
                setCaptureLook('photo');
                setMode('auto');
                setShowPromptBar(false);
              }}
            >
              {captureLook === 'photo' && modeHighlight}
              Photo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="osee-capture-mode"
              onClick={() => {
                notify({
                  title: 'Video',
                  message: 'Video capture is not available yet. Photo and Live AI still scan the frame.',
                  type: 'info',
                });
              }}
            >
              Video
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={captureLook === 'live'}
              className={`osee-capture-mode ${captureLook === 'live' ? 'active' : ''}`}
              onClick={() => {
                setCaptureLook('live');
                setMode('auto');
                setShowPromptBar(true);
              }}
            >
              {captureLook === 'live' && modeHighlight}
              Live AI
            </button>
          </div>

          <div className="osee-shutter-row">
            <button
              type="button"
              className="osee-gallery-thumb"
              onClick={() => handleTriggerGalleryUpload()}
              disabled={analyzing}
              aria-label={
                isTwoFrameCompare
                  ? `Upload photo for item ${activeCompareSlot}`
                  : 'Upload photo from gallery'
              }
            >
              {previewUrl ? (
                <img src={previewUrl} alt="" />
              ) : (
                <ImageIcon size={18} />
              )}
            </button>

            <button
              type="button"
              data-feedback="custom"
              className="osee-shutter-ring"
              onClick={handleShutterPress}
              disabled={analyzing}
              aria-label={
                isTwoFrameCompare
                  ? bothCompareSlotsReady
                    ? 'Compare item A and B'
                    : `Capture item ${activeCompareSlot}`
                  : previewUrl
                    ? 'Analyze selected image'
                    : cameraActive
                      ? 'Capture photo'
                      : 'Open camera'
              }
            >
              <span className="osee-shutter-glow" aria-hidden="true" />
              <span className="osee-shutter-inner">
                {analyzing ? (
                  <Loader2 size={24} className="spin-icon" />
                ) : (isTwoFrameCompare && bothCompareSlotsReady) || previewUrl ? (
                  mode === 'compare' ? <ArrowLeftRight size={22} /> : <Sparkles size={24} />
                ) : isTwoFrameCompare ? (
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#111827' }}>
                    {activeCompareSlot}
                  </span>
                ) : null}
              </span>
            </button>

            <button
              type="button"
              className="osee-cam-sidebtn"
              onClick={() => {
                if (cameraActive) switchCamera();
                else startCamera(undefined, null, { immediate: true });
              }}
              disabled={analyzing}
              aria-label="Switch camera"
            >
              <RefreshCw size={22} />
            </button>
          </div>
        </div>

        <div className="osee-home-indicator" aria-hidden="true" />

        {/* Interactive Image Region Selector */}
        <AnimatePresence>
          {cropperOpen && previewUrl && (
            <ImageRegionSelector
              imageSrc={previewUrl}
              busy={analyzing}
              stageLabel={stageLabel}
              onCancel={() => setCropperOpen(false)}
              onConfirmCrop={async (croppedFile) => {
                setCropperOpen(false);
                await selectFile(croppedFile);
                await runAnalysisOnFile(croppedFile);
              }}
            />
          )}
        </AnimatePresence>

        {/* Live Bluish-Purple Device Boundary Glow While Analyzing */}
        <GeminiEdgeGlow active={analyzing && initialPrefs.edgeGlowEnabled !== false} />
      </div>
    </div>
  );
}
