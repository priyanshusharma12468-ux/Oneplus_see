import {AskLabel} from '../components/AskLabel.jsx';
import {readPhoto} from '../personal/handoff.js';
import {Shutter} from '../components/GuideControls.jsx';
import {useActivity,useResume} from '../personal/useActivity.js';
import AskVoice from '../live/AskVoice.jsx';
import { cameraState } from '../logo/AIStateController.js';
import { LuminousMark, StatusMark } from '../components/LuminousMark.jsx';
import { modeUsed } from '../services/intelligence.js';
import { Motion, Presence } from '../components/Motion.jsx';
import { useAnimationPerformance } from '../hooks/useAnimation.js';
import {takeEditor} from '../services/guestAccess.js';
import {GuestUsage} from '../components/GuestAccess.jsx';
import { currentOwner } from '../utils/identity.js';
import { LENS_MODE_OPTIONS as OSEE_MODES } from '../utils/oseeOptions.js';
import { brightScene, cameraFrame, toneCurve } from '../utils/cameraFrame.js';
import { LiveObjectCard, FocusCorners } from '../components/LiveObjectCard.jsx';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  Camera,
  User, House, ChevronDown,
  ChevronUp,
  Clock,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType, useNavigate, useSearchParams } from 'react-router-dom';
import Thinking from '../components/Thinking.jsx';
import {pendingScan} from '../performance/pendingScan.js';
import {inspectImage} from '../performance/imageQuality.js';
import { GeminiEdgeGlow } from '../components/GeminiEdgeGlow.jsx';
import { ImageRegionSelector } from '../components/ImageRegionSelector.jsx';
import { useCamera } from '../hooks/useCamera.js';
import { useImageUpload } from '../hooks/useImageUpload.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { scanService } from '../services/scanService.js';
import { triggerFeedback } from '../utils/feedback.js';
import { optimizeImageForUpload, validateImageFile } from '../utils/imageOptimizer.js';
import { upsertLocalScan } from '../utils/localScans.js';
import { loadUserPreferences } from '../utils/preferences.js';
import {activateMode,quality} from '../performance/engine.js';


function trackLight(event) {
  const level = document.documentElement.dataset.motion;
  if (level === 'performance' || level === 'reduced') return;
  if (event.type === 'pointermove' && (event.pointerType === 'touch' || level !== 'high')) return;
  const button = event.target.closest('button:enabled');
  if (!button || !event.isPrimary) return;
  const bounds = button.getBoundingClientRect();
  button.style.setProperty('--light-x', (event.clientX - bounds.left) + 'px');
  button.style.setProperty('--light-y', (event.clientY - bounds.top) + 'px');
}

const Translation = lazy(() => import('../components/Translation.jsx'));
const LiveTranslation = lazy(() => import('../components/LiveTranslation.jsx'));
const opensEditor = mode => mode === 'translate' || mode === 'inside';
const SeeThrough = lazy(() => import('../components/SeeThrough.jsx'));

const primaryModes = OSEE_MODES.filter(({id}) => ['auto', 'compare'].includes(id));

export default function ScannerPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const scanLocation=useLocation();
  const openRequested=useNavigationType()==='PUSH' && scanLocation.state?.openCamera===true;
  const reloading=scanLocation.key==='default' && performance.getEntriesByType?.('navigation')[0]?.type==='reload';
  const [initialPrefs] = useState(() => loadUserPreferences());
  const motionLevel = useAnimationPerformance();
  const prefersReducedMotion = motionLevel === 'reduced' || motionLevel === 'performance';
  const modeHighlight = (
    <Motion as="span" effect="select" aria-hidden="true" className="osee-selection" />
  );
  const { notify } = useNotifications();
  const fileInputRef = useRef(null);
  const retaking=useRef(false);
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
    canSwitch,
    capturePhoto,
    cancelCapture,
  } = useCamera();
  const pinchFrame = useRef(null);
  useEffect(() => () => cancelAnimationFrame(pinchFrame.current), [cameraActive, applyZoom]);
  const pinchStateRef = useRef({ active: false, startDist: 0, startZoom: 1 });
  const pipVideoRef = useRef(null);
  const [isPinching, setIsPinching] = useState(false);
  const [pipExpanded, setPipExpanded] = useState(true);

  const productNames = initialPrefs.liveProductNames === true && !/^(guest|local):/.test(currentOwner());
  const requestedMode = searchParams.get('mode') || (initialPrefs.defaultMode === 'inside' ? 'auto' : initialPrefs.defaultMode);
  const [mode, setMode] = useState(OSEE_MODES.some(item => item.id === requestedMode) ? requestedMode : 'auto');
  const [offlineTranslation,setOfflineTranslation] = useState(!navigator.onLine);
  const [modeNotice,setModeNotice]=useState(null);
  useEffect(()=>activateMode(mode),[mode]);
  const [advanced,setAdvanced]=useState(mode==='inside' && (searchParams.has('saved')||searchParams.get('advanced')==='1'));
  useEffect(()=>{
    if (!modeNotice) return;
    const timer=setTimeout(()=>setModeNotice(null),1000);
    return ()=>clearTimeout(timer);
  },[modeNotice]);
  const [translationState,setTranslationState]=useState('live');
  const [translationTarget,setTranslationTarget] = useState(initialPrefs.defaultTranslateLanguage);
  const [translationPrefill, setTranslationPrefill] = useState(null);
  const [exploring, setExploring] = useState(['inside','translate'].includes(mode) && searchParams.has('saved'));
  const resumeRow=useResume('compare');
  const [compareLayout, setCompareLayout] = useState(resumeRow?.data.mode||'single');
  const [compareSlots, setCompareSlots] = useState({
    A: { file: null, url: null },
    B: { file: null, url: null },
  });
  const [activeCompareSlot, setActiveCompareSlot] = useState('A');
  const compareSlotInputRef = useRef(null);
  const uploadTargetSlotRef = useRef('A');
  const [prompt, setPrompt] = useState(resumeRow?.data.draft||searchParams.get('prompt') || '');
  useActivity(mode,mode==='compare'?{kind:'compare',mode:compareLayout,draft:prompt}:null,'Camera comparison',null,resumeRow);
  const [showPromptBar, setShowPromptBar] = useState(Boolean(resumeRow?.data.draft||searchParams.get('prompt')));
  const [toolsOpen, setToolsOpen] = useState(false);
  const [bright, setBright] = useState(false);
  const hdrOn = cameraActive && bright;
  const [frameRatio, setFrameRatio] = useState('16:9');

  const [cropperOpen, setCropperOpen] = useState(false);
  const [thinking,setThinking]=useState({});
  const [unfinished,setUnfinished]=useState(null);
  const draft=useRef(null);
  const [qualityHint,setQualityHint]=useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [stageLabel, setStageLabel] = useState('Understanding image...');
  const [analysisError, setAnalysisError] = useState('');

  useEffect(() => {
    if (!cameraActive || analyzing) return;
    const grid = document.createElement('canvas');
    grid.width = 24;
    grid.height = 24;
    const ctx = grid.getContext('2d', {willReadFrequently:true});
    let last = false;
    function measure() {
      const video = videoRef.current;
      if (!ctx || document.hidden || !video?.clientWidth || video.readyState < 2) return;
      const {sx,sy,sw,sh} = cameraFrame(video.videoWidth,video.videoHeight,frameRatio,
        video.clientHeight > video.clientWidth,digitalZoomScale);
      ctx.drawImage(video,sx,sy,sw,sh,0,0,24,24);
      last = brightScene(ctx.getImageData(0,0,24,24).data,last);
      setBright(last);
    }
    measure();
    const timer = setInterval(measure,quality().fps===30?1200:600);
    return () => clearInterval(timer);
  },[cameraActive,frameRatio,digitalZoomScale,videoRef,analyzing]);

  const handleZoomChange = useCallback(
    (nextZoomVal) => {
      applyZoom(nextZoomVal);
      triggerFeedback('zoom');
    },
    [applyZoom]
  );

  const modeRef = useRef(mode);
  const compareLayoutRef = useRef(compareLayout);
  const promptRef = useRef(prompt);
  useEffect(() => {
    modeRef.current = mode;
    compareLayoutRef.current = compareLayout;
    promptRef.current = prompt;
  }, [mode, compareLayout, prompt]);

  const slotUploads=useRef({});
  const cancelSlots=useCallback(()=>{
    const jobs=Object.values(slotUploads.current);
    slotUploads.current={};
    for(const controller of jobs)controller.abort();
    return jobs.length>0;
  },[]);
  useEffect(()=>cancelSlots,[cancelSlots]);
  const compareSlotsRef = useRef(compareSlots);
  useEffect(() => {
    compareSlotsRef.current = compareSlots;
  }, [compareSlots]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (compareSlotsRef.current.A.url) URL.revokeObjectURL(compareSlotsRef.current.A.url);
      if (compareSlotsRef.current.B.url) URL.revokeObjectURL(compareSlotsRef.current.B.url);
    };
  }, []);

  const clearCompareSlots = useCallback(() => {
    cancelSlots();
    setCompareSlots((prev) => {
      if (prev.A.url) URL.revokeObjectURL(prev.A.url);
      if (prev.B.url) URL.revokeObjectURL(prev.B.url);
      return { A: { file: null, url: null }, B: { file: null, url: null } };
    });
    setActiveCompareSlot('A');
  }, [cancelSlots]);

  const assignCompareSlot = useCallback(async (slot, candidateFile) => {
    if (!candidateFile) return false;
    const validation = validateImageFile(candidateFile);
    if (!validation.valid) {
      setAnalysisError(validation.error);
      return false;
    }
    slotUploads.current[slot]?.abort();
    const controller=new AbortController();
    slotUploads.current[slot]=controller;
    const optimized = await optimizeImageForUpload(candidateFile,{signal:controller.signal});
    if(slotUploads.current[slot]===controller)delete slotUploads.current[slot];
    if(controller.signal.aborted || !optimized)return false;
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

  const subject = useRef(null);
  const [capturedSubjects] = useState(()=>new WeakMap());
  const runAnalysisOnFile = useCallback(
    async (targetFile, secondTargetFile = null) => {
      if (!targetFile || scanInFlightRef.current) return;
      if (opensEditor(modeRef.current)) {
        stopCamera();
        setExploring(true);
        return;
      }
      scanInFlightRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const selectedModeConfig =
        OSEE_MODES.find((m) => m.id === modeRef.current) || OSEE_MODES[0];

      const question=promptRef.current.trim();
      let effectivePrompt = question || selectedModeConfig.defaultPrompt || '';
      if (!question && initialPrefs.responseDetailLevel === 'detailed' && modeRef.current !== 'compare') {
        effectivePrompt = effectivePrompt
          ? `${effectivePrompt} Provide thorough practical details and rich attributes.`
          : 'Provide thorough practical insights, specifications, and 5-6 detailed attribute boxes.';
      }

      setToolsOpen(false);
      setShowPromptBar(false);
      setAnalyzing(true);
      setThinking({subject:capturedSubjects.get(targetFile)||''});
      setUnfinished(null);
      const owner=currentOwner();
      const slot={id:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),file:targetFile,question,owner};
      if(modeRef.current==='auto'&&!secondTargetFile){
        draft.current=slot;
        pendingScan('save',slot,owner);
      }
      setStageLabel(
        modeRef.current === 'compare' ? 'Comparing both items...' : 'Understanding image...'
      );
      setAnalysisError('');
      stopCamera();

      try {
        const isCompare = modeRef.current === 'compare';
        let qrInfo=null,qrChecked=false;
        const qrPromise =
          !isCompare && !secondTargetFile
            ? import('../utils/qrDecoder.js').then(m=>m.decodeQrFromImage(targetFile,controller.signal)).catch(() => null)
            : Promise.resolve(null);
        qrPromise.then(value=>{qrInfo=value;qrChecked=true});
        const analysisPromise = scanService.analyzeImage({
          file: targetFile,
          subject: !isCompare ? capturedSubjects.get(targetFile) : undefined,
          secondFile: secondTargetFile,
          prompt: effectivePrompt,
          mode: selectedModeConfig.backendMode,
          compareLayout: isCompare ? compareLayoutRef.current : 'single',
          signal: controller.signal,
          onStage: (evt) => {
            if (controller.signal.aborted) return;
            if(evt.scanId)pendingScan('link',{id:slot.id,scanId:evt.scanId},owner);
            setThinking(old=>({...old,phase:evt.phase,preview:evt.preview||old.preview}));
            if (evt?.message) {
              setStageLabel(evt.message);
            } else if (evt?.stage) {
              setStageLabel(`${evt.stage}...`);
            }
          },
        });

        const result = await analysisPromise;
        if (controller.signal.aborted||owner!==currentOwner()) return;
        const enrichedResult = {
          ...result,
          scanMode:modeRef.current,
          prompt:question,
          category: qrInfo ? 'code' : result.category,
          detectedQr: qrInfo || null,
          qrChecked:qrChecked&&!isCompare&&!secondTargetFile,
        };
        upsertLocalScan(enrichedResult);
        pendingScan('remove',slot,owner);
        draft.current=null;
        triggerFeedback('success');
        navigate(`/results/${result.scanId}`, { state: { owner:currentOwner(), scan: enrichedResult, completed:true } });
      } catch (err) {
        if (!controller.signal.aborted && err.code !== 'ABORTED') {
          if([400,401,403,413,422].includes(err.status))pendingScan('remove',slot,owner);
          const message = err.message || 'Image analysis failed.';
          setAnalysisError(message);
          notify({ title: 'Analysis failed', message, type: 'error' });
        }
      } finally {
        // Release any outstanding QR worker. Results can finish decoding from the saved image.
        controller.abort();
        if (abortControllerRef.current === controller) {
          scanInFlightRef.current=false;
          abortControllerRef.current=null;
          setAnalyzing(false);
        }
      }
    },
    [capturedSubjects, initialPrefs.responseDetailLevel, navigate, notify, stopCamera]
  );

  const {
    file,
    previewUrl,
    error: uploadError,
    isDragging,
    selectFile,
    cancelUpload,
    clearImage,
    handleInputChange,
    dragHandlers,
  } = useImageUpload({
    onFileReady: (readyFile) => {
      stopCamera();
      if (opensEditor(modeRef.current)) {
        setExploring(true);
        return;
      }
      if (initialPrefs.defaultCropBeforeScan) {
        setCropperOpen(true);
        return;
      }
      if (initialPrefs.autoScanUpload || (showPromptBar && prompt.trim())) {
        runAnalysisOnFile(readyFile);
      }
    },
  });

  useEffect(() => {
    if (previewUrl || exploring) return;
    if (retaking.current) {
      retaking.current=false;
      startCamera(undefined,null,{immediate:true});
    } else if (searchParams.get('upload') === '1') {
      fileInputRef.current?.click();
    } else if (
      !reloading && !searchParams.has('idle') && (initialPrefs.autoStartCamera || openRequested) &&
      navigator?.mediaDevices?.getUserMedia
    ) {
      startCamera();
    }
    return stopCamera;
  }, [reloading, searchParams, previewUrl, exploring, startCamera, stopCamera, initialPrefs.autoStartCamera, openRequested]);

  const imported=useRef(false);
  useEffect(()=>{
    const id=searchParams.get('fromScan');
    if(imported.current||!id)return;
    let active=true;
    queueMicrotask(async()=>{
      if(!active||imported.current)return;
      imported.current=true;
      try{
        const source=id==='guest'?takeEditor('/api/seethrough')?.get('image'):readPhoto(id,mode);
        if(!source)throw new Error();
        if(mode==='compare'){
          setCompareLayout('two');
          await assignCompareSlot('A',source);
        }else if(opensEditor(mode)&&await selectFile(source)&&active)setExploring(true);
      }catch{if(active)setAnalysisError('The original photo is unavailable. Choose a photo to continue.')}
    });
    return ()=>{active=false};
  },[searchParams,mode,assignCompareSlot,selectFile]);
  const isTwoFrameCompare = mode === 'compare' && compareLayout === 'two';
  const bothCompareSlotsReady = Boolean(compareSlots.A.file && compareSlots.B.file);
  const anyCompareSlotsFilled = Boolean(compareSlots.A.url || compareSlots.B.url);
  const showTelephotoPip = mode !== 'translate' && cameraActive && !previewUrl && !analyzing && zoom > 2 && !isPinching;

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

  const capturing=useRef(false);
  async function handleShutterPress(){
    if(capturing.current||scanInFlightRef.current)return;
    capturing.current=true;
    try{await shutter()}
    catch(error){if(error.name!=='AbortError')setAnalysisError('Could not prepare the photo. Try again or choose another image.')}
    finally{capturing.current=false}
  }
  const shutter = async () => {
    if (analyzing) return;
    if (isTwoFrameCompare) {
      if (bothCompareSlotsReady) {
        await runAnalysisOnFile(compareSlots.A.file, compareSlots.B.file);
        return;
      }
      if (cameraActive) {
        triggerFeedback('shutter');
        const captured = await capturePhoto(frameRatio, hdrOn);
        if (captured) {
          const other = activeCompareSlot === 'A' ? 'B' : 'A';
          if (await assignCompareSlot(activeCompareSlot, captured) && compareSlots[other].file) {
            stopCamera();
          }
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
      triggerFeedback('shutter');
      await runAnalysisOnFile(file);
      return;
    }
    if (cameraActive) {
      triggerFeedback('shutter');
      const captured = await capturePhoto(frameRatio, hdrOn);
      if (captured) {
        const observed = mode==='auto' && Date.now()-subject.current?.time<3000 ? subject.current.name : null;
        const optimized = await selectFile(captured);
        if (optimized) {
          if (observed) capturedSubjects.set(optimized,observed);
          if (opensEditor(mode)) {
            stopCamera();
            setExploring(true);
            return;
          }
          if (showPromptBar && prompt.trim()) {
            await runAnalysisOnFile(optimized);
            return;
          }
          if (initialPrefs.defaultCropBeforeScan || !initialPrefs.autoScanUpload) {
            if(initialPrefs.defaultCropBeforeScan)setCropperOpen(true);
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
    if (analyzing || capturing.current) return;
    const trimmed = prompt.trim();
    if (!trimmed && file) return runAnalysisOnFile(file);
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
    if (cameraActive && !isTwoFrameCompare) return handleShutterPress();
    setShowPromptBar(false);
    navigate(`/chat?q=${encodeURIComponent(trimmed)}&auto=1`);
  };

  useEffect(()=>{
    if(!file||analyzing)return;
    const controller=new AbortController();
    inspectImage(file,controller.signal).then(text=>{
      if(!controller.signal.aborted)setQualityHint({file,text});
    }).catch(()=>{});
    return ()=>controller.abort();
  },[file,analyzing]);

  useEffect(()=>{
    if(file||analyzing||mode!=='auto'||searchParams.has('fromScan'))return;
    let active=true;
    pendingScan().then(item=>{
      if(active&&item?.owner===currentOwner())setUnfinished(item);
    });
    return ()=>{active=false};
  },[file,analyzing,mode,searchParams]);

  function retake() {
    if(draft.current)pendingScan('remove',draft.current,draft.current.owner);
    draft.current=null;
    setUnfinished(null);
    cancelCapture();
    abortControllerRef.current?.abort();
    abortControllerRef.current=null;
    scanInFlightRef.current=false;
    setAnalyzing(false);
    setToolsOpen(false);
    setShowPromptBar(false);
    setPrompt('');
    setAnalysisError('');
    retaking.current=Boolean(previewUrl);
    clearImage();
    if (isTwoFrameCompare) clearCompareSlots();
    // The camera effect restarts when the preview disappears.
    if (!previewUrl && !cameraActive) {
      startCamera(undefined,null,{immediate:true});
    }
  }

  const handleTriggerGalleryUpload = (explicitSlot = null) => {
    if (isTwoFrameCompare) {
      uploadTargetSlotRef.current = explicitSlot || activeCompareSlot;
      compareSlotInputRef.current?.click();
      return;
    }
    fileInputRef.current?.click();
  };

  const swipe = useRef(null);
  const modeIndex = primaryModes.findIndex(item => item.id === mode);
  const savedMode = primaryModes.find(item => item.id === initialPrefs.defaultMode) || primaryModes[0];

  function selectMode(next) {
    if (analyzing || !next) return;
    setModeNotice({label:next.label});
    setToolsOpen(false);
    if (next.id===mode) return;
    cancelCapture();
    const uploading=cancelUpload();
    const comparing=cancelSlots();
    if((uploading || comparing) && !previewUrl && !cameraActive && !cameraStarting && initialPrefs.autoStartCamera){
      startCamera(undefined,null,{immediate:true});
    }
    modeUsed(next.id);
    if(next.id==='translate') setTranslationState('choose');
    setMode(next.id);
    if (opensEditor(next.id)) setShowPromptBar(false);
    setAnalysisError('');
    triggerFeedback('zoom');
  }

  function startSwipe(e) {
    swipe.current = e.touches.length === 1 ? e.touches[0] : null;
  }
  function finishSwipe(e) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(32, Math.abs(dy) * 1.4)) selectMode(primaryModes[modeIndex < 0 ? 0 : modeIndex + (dx < 0 ? 1 : -1)]);
  }

  const notice=modeNotice && <div className="camera-mode-notice" key={modeNotice.label} role="status">{modeNotice.label}</div>;
  const reviewing=Boolean(previewUrl && !isTwoFrameCompare);
  const frozen=reviewing || analyzing;
  const activity=cameraState({analyzing,mode,cameraActive,translationState,analysisError,stageLabel});

  if (exploring) {
    const Editor = mode === 'translate' ? Translation : SeeThrough;
    return (
      <Suspense fallback={<div className="osee-desktop-stage">Loading editor…</div>}>
        <Editor advanced={advanced} offline={offlineTranslation} setOffline={setOfflineTranslation}
          target={translationTarget} setTarget={setTranslationTarget} initialQuestion={prompt} initialRegion={translationPrefill} trackLight={trackLight} file={file} photo={previewUrl} onClose={() => {
          clearImage();
          setTranslationPrefill(null);
          setExploring(false);
        }} />
      </Suspense>
    );
  }

  return (
    <div className="osee-desktop-stage">
      <div className="osee-mobile-viewport prism-camera" data-active={cameraActive} {...dragHandlers} onPointerDownCapture={trackLight} onPointerMoveCapture={trackLight} aria-label="Luminous Visual Scanner">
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

        <svg width="0" height="0" style={{position:'absolute'}} aria-hidden="true">
          <filter id="lumio-tone" colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={toneCurve.join(' ')} />
              <feFuncG type="table" tableValues={toneCurve.join(' ')} />
              <feFuncB type="table" tableValues={toneCurve.join(' ')} />
            </feComponentTransfer>
          </filter>
        </svg>
        <div className="camera-bounds">
        <div className="camera-frame" data-ratio={frameRatio}>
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
            filter: hdrOn ? 'url(#lumio-tone)' : undefined,
          }}
        />

        </div>
        </div>

        {cameraActive && !previewUrl && screenLightOn && (
          <div className="osee-screen-flash-fill" aria-hidden="true" />
        )}

        {previewUrl && (
          <Motion as="img" effect="photo"
            src={previewUrl}
            alt="Selected scan target"
            className="osee-camera-feed"
            style={{ objectFit: 'contain', background: 'var(--bg-page)' }}
          />
        )}

        {!cameraActive && !previewUrl && (
          <div className="osee-camera-idle" aria-hidden="true" />
        )}

        {!frozen && !(mode==='translate' && translationState==='choose') && notice}
        {frozen ? <Motion className="osee-review" effect="menu">
          <button type="button" className="osee-glass-pill osee-retake" onClick={retake}>
            <RefreshCw size={16}/>Retake
          </button>
          <div className="osee-glass-pill osee-review-ai">
          <StatusMark lightweight state={activity} detail={analyzing?stageLabel:analysisError}/>
          <button type="button" aria-label="Ask Luminous"
            aria-expanded={showPromptBar} disabled={analyzing}
            onClick={()=>setShowPromptBar(open=>!open)}>
            <AskLabel paused={toolsOpen||showPromptBar||!!prompt||analyzing}/>
          </button>
          </div>
        </Motion> : <>
        <div className="osee-camera-topbar osee-camera-topbar--look">
          {isTwoFrameCompare && anyCompareSlotsFilled && (
            <button type="button" className="osee-cam-chip osee-cam-chip--edge" onClick={retake}>Reset</button>
          )}
          <div className="osee-cam-cluster">
            <AskVoice dictationOnly disabled={analyzing} onText={text=>{
              setPrompt(value=>(value+' '+text).trim().slice(0,1000));
              setShowPromptBar(true);
              setToolsOpen(false);
            }}/>
            <StatusMark state={activity} lightweight={cameraActive} detail={analyzing?stageLabel:analysisError}/>
            <button
              type="button"
              data-control="flash"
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
                setShowPromptBar((open) => !open);
                setToolsOpen(false);
              }}
              aria-expanded={showPromptBar}
              aria-label="Ask Luminous"
            >
              <AskLabel paused={toolsOpen||showPromptBar||!!prompt||analyzing}/>
            </button>

            <button
              type="button"
              className="osee-cam-chip prism-ratio"
              data-control="ratio"
              disabled={Boolean(previewUrl) || analyzing}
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
                setShowPromptBar(false);
              }}
              aria-expanded={toolsOpen}
              data-control="settings"
              aria-label="Camera tools"
            >
              <Settings size={18} className="camera-gear" />
            </button>
          </div>

          <Presence show={toolsOpen}
            className="osee-cam-popover osee-cam-popover--right camera-shortcuts"
          >
            {() => <>
              <GuestUsage compact/>
              <button className="osee-cam-popover-item" data-tool="home" onClick={()=>navigate('/home')}><House size={16}/> Home</button>
              <button className="osee-cam-popover-item" data-tool="profile" onClick={()=>navigate('/profile')}><User size={16}/> Profile</button>
              <button
                type="button"
                className="osee-cam-popover-item" data-tool="history"
                onClick={() => {
                  setToolsOpen(false);
                  navigate('/history');
                }}
              >
                <Clock size={15} />
                <span>History</span>
              </button>
              <button
                type="button"
                className="osee-cam-popover-item" data-tool="settings"
                onClick={() => {
                  setToolsOpen(false);
                  navigate('/settings');
                }}
              >
                <Settings size={15} />
                <span>Settings</span>
              </button>
            </>}
          </Presence>
        </div>


        </>}
        {/* Mobile-First Ask Bar */}
        <Presence show={showPromptBar && !analyzing}
          style={{ position: 'relative', zIndex: 14, padding: '0 16px', display: 'flow-root' }}
        >
          {() => <>
            <form
              className="osee-camera-ask"
              onSubmit={handleAskSubmit}
              style={{
                marginTop: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 6px',
                borderRadius: 9999,
              }}
            >
              <button
                type="button"
                onClick={() => setShowPromptBar(false)}
                aria-label="Close Ask bar"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9999,
                  background: 'var(--camera-tint)',
                  color: 'var(--text-primary)',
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
                maxLength={1000}
                aria-label="Ask about the photo"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  reviewing ? 'Ask a question or tap ↑ to scan' : cameraActive
                    ? 'Ask about what you are scanning...'
                    : 'Ask Luminous…'
                }
                disabled={analyzing}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 16,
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
                    color: 'var(--text-secondary)',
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
                disabled={analyzing || (!reviewing && !prompt.trim())}
                aria-label={reviewing && !prompt.trim() ? 'Analyze photo' : cameraActive || previewUrl ? 'Scan with question' : 'Send question'}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9999,
                  background: reviewing || prompt.trim() ? 'var(--text-primary)' : 'var(--camera-tint)',
                  color: reviewing || prompt.trim() ? 'var(--text-inverse)' : 'var(--text-tertiary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ArrowUp size={16} strokeWidth={2.4} />
              </button>
            </form>
          </>}
        </Presence>

        {unfinished&&unfinished.owner===currentOwner()&&!file&&!analyzing&&mode==='auto'&&<div className="scan-resume">
          <strong>Unfinished scan</strong>
          <button type="button" onClick={async()=>{
            if(unfinished.scanId){
              try{
                const {scan}=await scanService.getScan(unfinished.scanId);
                if(scan&&unfinished.owner===currentOwner()){
                  pendingScan('remove',unfinished);
                  upsertLocalScan(scan);
                  navigate('/results/'+scan.scanId,{state:{scan,owner:currentOwner()}});
                  return;
                }
              }catch{/* Restore for manual review, never replay an uncertain request. */}
            }
            if(unfinished.owner!==currentOwner())return;
            draft.current=unfinished;
            setPrompt(unfinished.question);
            setShowPromptBar(Boolean(unfinished.question));
            if(await selectFile(unfinished.file))stopCamera();
            setUnfinished(null);
          }}>Review</button>
          <button type="button" onClick={()=>{pendingScan('remove',unfinished);setUnfinished(null)}}>Discard</button>
        </div>}
        {frozen && analyzing && <div className="osee-review-progress">
          <Thinking activity={activity} stage={stageLabel} phase={thinking.phase} preview={thinking.preview}
            subject={[prompt,thinking.subject,thinking.preview?.category,thinking.preview?.title].join(' ')} cancel={retake}/>
        </div>}
        {reviewing && !analyzing && !cropperOpen && (
          <div className="osee-review-actions">
            {!analysisError&&qualityHint?.file===file&&qualityHint?.text&&<small className="osee-review-error">{qualityHint.text}</small>}
            {analysisError && <div className="osee-review-error" role="alert">{analysisError}</div>}
            <button type="button" className="osee-shutter-ring" data-feedback="custom"
              aria-label={prompt.trim() ? 'Search photo with question' : 'Search photo'}
              onClick={handleShutterPress}>
              <span className="osee-shutter-glow" aria-hidden="true"/>
              <span className="osee-shutter-inner"><Search size={28} strokeWidth={2.3}/></span>
            </button>
          </div>
        )}
        {!frozen && <>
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
            startSwipe(e);
            if (!cameraActive || previewUrl || e.touches.length !== 2) return;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            setIsPinching(true);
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
            // Coalesce touch events and reserve haptics for intentional preset taps.
            const next = pinchStateRef.current.startZoom * ratio;
            cancelAnimationFrame(pinchFrame.current);
            pinchFrame.current = requestAnimationFrame(() => applyZoom(next));
          }}
          onTouchEnd={(e) => {
            finishSwipe(e);
            pinchStateRef.current.active = false;
            setIsPinching(false);
          }}
          onTouchCancel={() => {
            swipe.current = null;
            pinchStateRef.current.active = false;
            setIsPinching(false);
          }}
        >


          {mode==='inside' && !previewUrl && !analyzing && <button className="scan360-choice"
            aria-pressed={advanced} onClick={()=>setAdvanced(!advanced)}>
            {advanced?'360° Scan · Capture front first':'360° Scan'}
          </button>}
          {mode==='translate' && !previewUrl && !analyzing && (
            <Suspense fallback={null}>
              <LiveTranslation capture={handleShutterPress} notice={notice} state={translationState} setState={setTranslationState} offline={offlineTranslation} videoRef={videoRef} zoom={digitalZoomScale} ratio={frameRatio}
                active={cameraActive && !isPinching && !toolsOpen && !showPromptBar}
                target={translationTarget} setTarget={setTranslationTarget}
                openReader={(region)=>{setTranslationPrefill(region||null);stopCamera();setExploring(true);}} />
            </Suspense>
          )}
          {cameraActive && initialPrefs.localRecognition && mode === 'auto' && !previewUrl && !analyzing ? (
            <LiveObjectCard subject={subject} onSelect={id=>selectMode(OSEE_MODES.find(item=>item.id===id))} videoRef={videoRef} zoom={digitalZoomScale} productNames={productNames}
              paused={isPinching || toolsOpen || showPromptBar || cropperOpen} />
          ) : <FocusCorners />}

          {cameraActive && mode === 'compare' && compareLayout === 'single' && !previewUrl && !analyzing && (
            <div className="osee-compare-split-guide" aria-hidden="true">
              <span>Item A</span>
              <span className="osee-compare-split-line" />
              <span>Item B</span>
            </div>
          )}

          {cameraActive && !previewUrl && !analyzing && (
            <div className="osee-zoom-stack" aria-label="Camera zoom">
              {isPinching && <span className="pinch-value">{zoom.toFixed(1)}×</span>}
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
                        <Motion as="span" effect="select" aria-hidden="true" className="osee-selection" />
                      )}
                      {preset}x
                    </button>
                  );
                })}
            </div>
          )}



          {!cameraActive && !previewUrl && !analyzing && (
            <div
              style={{
                padding: 22,
                textAlign: 'center',
                color: 'var(--text-primary)',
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
                <Camera size={24} color="white" />
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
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
                  style={{ fontSize: 13, background: 'var(--text-primary)', color: 'var(--text-inverse)' }}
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
          <Presence show={showTelephotoPip}
            className="osee-zoom-pip-pill"
            aria-label={`Live telephoto preview at ${zoom.toFixed(1)}x`}
          >
            {() => <>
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
            </>}
          </Presence>

          {/* Two-Frame Compare Dual Slot Bar (Capture or Upload A + B) */}
          {isTwoFrameCompare && !analyzing && (
            <div className="osee-compare-slots-wrap">
              <Motion className="osee-compare-slots">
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
              </Motion>

              {bothCompareSlotsReady && (
                <button
                  type="button"
                  className="osee-glass-pill"
                  onClick={() => runAnalysisOnFile(compareSlots.A.file, compareSlots.B.file)}
                  style={{
                    fontSize: 13,
                    padding: '0 16px',
                    background: 'var(--text-primary)',
                    color: 'var(--text-inverse)',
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

          {mode==='auto' && !analyzing && !showPromptBar && !toolsOpen && (
            <button className="prism-suggestion" onClick={()=>selectMode(savedMode)}>
              <Sparkles size={16} /> Suggested: <span>{savedMode.label}</span>
            </button>
          )}
          <div className="osee-capture-modes" role="group" aria-label="Scan mode"
            onKeyDown={e=>{
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              e.preventDefault();
              const buttons = Array.from(e.currentTarget.querySelectorAll('.osee-capture-mode'));
              const next = buttons.indexOf(e.target) + (e.key === 'ArrowLeft' ? -1 : 1);
              selectMode(primaryModes[next]);
              const target = buttons[next];
              if (target) requestAnimationFrame(()=>target.focus({preventScroll:true}));
            }}>
            <div className="mode-window">
            {primaryModes.map(({ id, label, icon: Icon, badgeBg }, index) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  title={label}
                  disabled={analyzing}
                  className={`osee-capture-mode ${active ? 'active' : ''}`}
                  onClick={() => selectMode(primaryModes[index])}
                >
                  {active && modeHighlight}
                  <span className="osee-mode-thumb feature-icon" style={{background:badgeBg}} aria-hidden="true">
                    <Icon size={14} />
                  </span>
                  {label}
                </button>
              );
            })}
            </div>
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

            <Shutter
              onClick={handleShutterPress}
              disabled={analyzing}
              aria-label={
                isTwoFrameCompare
                  ? bothCompareSlotsReady
                    ? 'Compare item A and B'
                    : `Capture item ${activeCompareSlot}`
                  : mode === 'translate' && (previewUrl || cameraActive) ? 'Capture and translate text'
                  : mode === 'inside' && (previewUrl || cameraActive)
                    ? 'Freeze and explore'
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
                  <LuminousMark size={34} state={activity} lightweight/>
                ) : (isTwoFrameCompare && bothCompareSlotsReady) || previewUrl ? (
                  mode === 'compare' ? <ArrowLeftRight size={22} /> : <Sparkles size={24} />
                ) : isTwoFrameCompare ? (
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#111827' }}>
                    {activeCompareSlot}
                  </span>
                ) : null}
              </span>
            </Shutter>

            <button
              type="button"
              className="osee-cam-sidebtn"
              style={!cameraActive||!canSwitch?{visibility:"hidden"}:undefined}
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
        </>}

        {/* Interactive Image Region Selector */}
          {cropperOpen && previewUrl && (
            <ImageRegionSelector
              imageSrc={previewUrl}
              busy={analyzing}
              stageLabel={stageLabel}
              onCancel={() => setCropperOpen(false)}
              onConfirmCrop={async (croppedFile) => {
                setCropperOpen(false);
                if(await selectFile(croppedFile))await runAnalysisOnFile(croppedFile);
              }}
            />
          )}

        {/* Live Bluish-Purple Device Boundary Glow While Analyzing */}
        <GeminiEdgeGlow active={analyzing && initialPrefs.edgeGlowEnabled !== false} />
      </div>
    </div>
  );
}
