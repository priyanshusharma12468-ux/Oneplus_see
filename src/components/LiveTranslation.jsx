import {Selection} from '../components/Selection.jsx';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Orbit,
  BookOpen,
  Check,
  Crop,
  Eye,
  Languages,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { cameraFrame } from '../utils/cameraFrame.js';
import { codeFor, languages } from '../utils/translation.js';
import { InstantTranslateEngine } from '../translation/instantTranslateEngine.js';
import {
  loadTranslatePreferences,
  recordRecentLanguage,
  saveTranslatePreferences,
  swapTranslateLanguages,
  toggleFavoritePair,
} from '../translation/languageEngine.js';
import { LiveTranslationOverlay } from '../translation/overlayRenderer.jsx';
import { checkPairAvailability } from '../translation/translatorEngine.js';
import '../styles/translation.css';

const nativeNames = Object.fromEntries(
  Object.entries(languages).map(([code, name]) => {
    const native = Intl.DisplayNames
      ? new Intl.DisplayNames([code], { type: 'language' }).of(code)
      : name;
    return [name, native];
  }),
);

function LanguagePicker({
  source,
  onSelectSource,
  target,
  onSelectTarget,
  onSwap,
  offline,
  close,
  notice,
}) {
  const dialog = useRef(null);
  const [prefs, setPrefs] = useState(loadTranslatePreferences);
  const [query, setQuery] = useState('');
  const [pairStatus, setPairStatus] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const srcCode = source === 'auto' ? 'en' : source;
    const dstCode = codeFor(target);
    checkPairAvailability(srcCode, dstCode).then((status) => {
      if (!cancelled) setPairStatus(status);
    });
    return () => {
      cancelled = true;
    };
  }, [source, target]);

  const term = query.trim().toLowerCase();
  const names = [
    ...new Set([
      target,
      ...(prefs.recentLanguages || []),
      'English',
      'Hindi',
      ...Object.values(languages).sort(),
    ]),
  ].filter(
    (name) =>
      languages[codeFor(name)] &&
      [name, nativeNames[name], codeFor(name)].some((value) =>
        value?.toLowerCase().includes(term),
      ),
  );

  const favorites = (prefs.favoritePairs || [])
    .map((pair) => {
      const [srcCode, dstCode] = String(pair).split('->');
      return {
        key: pair,
        source: srcCode || 'auto',
        targetCode: dstCode || 'en',
        targetName: languages[dstCode],
      };
    })
    .filter((f) => Boolean(f.targetName));
  const recents = (prefs.recentLanguages || []).filter((n) => n !== target).slice(0, 4);
  const targetCode = codeFor(target);
  const pairKey = `${source || 'auto'}->${targetCode}`;
  const isFavorited = (prefs.favoritePairs || []).includes(pairKey);

  const handleToggleFavorite = () => {
    const next = toggleFavoritePair(source, target);
    setPrefs(next);
  };

  return (
    <dialog
      ref={dialog}
      className="tr-picker"
      onCancel={close}
      onClick={event=>{
        if(event.target!==event.currentTarget)return;
        const box=event.currentTarget.getBoundingClientRect();
        if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close();
      }}
      aria-labelledby="tr-title"
      onTouchStart={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {notice}
      <div className="tr-line">
        <h2 id="tr-title">
          <Languages aria-hidden="true" />
          Translate into
        </h2>
        <div className="it-picker-top-btns">
          <button
            type="button"
            aria-label={isFavorited ? 'Remove favorite pair' : 'Save favorite pair'}
            aria-pressed={isFavorited}
            onClick={handleToggleFavorite}
          >
            <Star size={16} />
          </button>
          <button type="button" aria-label="Close language picker" onClick={close}>
            <X />
          </button>
        </div>
      </div>

      <div className="it-picker-pair-row">
        <div className="choice-field it-pair-select">
          <span>From</span>
          <Selection label="Source language" value={source} onChange={nextValue=> onSelectSource(nextValue)} variant={'search'}
            options={[{value:'auto',label:'Auto detect'},...Object.entries(languages).map(([value,label])=>({value,label}))]}/>
        </div>

        <button
          type="button"
          className="it-swap-btn"
          aria-label="Swap source and target languages"
          onClick={onSwap}
        >
          <ArrowLeftRight size={15} />
        </button>

        <div className="it-pair-target-badge">
          <span>To</span>
          <strong>{target}</strong>
        </div>
      </div>

      <p className="it-picker-sub">
        {offline
          ? `Offline mode · Chrome pack: ${pairStatus || 'checking'}`
          : `On-device OCR + ${
              pairStatus === 'available'
                ? 'instant local translation ready'
                : pairStatus === 'downloadable'
                  ? 'local model downloadable'
                  : 'hybrid local + fallback translation'
            }`}
      </p>

      {(favorites.length > 0 || recents.length > 0) && !term && (
        <div className="it-picker-chips" aria-label="Recent and favorite languages">
          {favorites.slice(0, 3).map((fav) => (
            <button
              key={fav.key}
              type="button"
              className="it-quick-chip fav"
              onClick={() => {
                onSelectSource(fav.source);
                onSelectTarget(fav.targetName);
              }}
            >
              <Star size={11} aria-hidden="true" />
              {(fav.source === 'auto' ? 'Auto' : fav.source.toUpperCase())} → {fav.targetName}
            </button>
          ))}
          {recents.map((name) => (
            <button
              key={name}
              type="button"
              className="it-quick-chip"
              onClick={() => onSelectTarget(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <label className="tr-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label="Search target languages"
          placeholder="Search target languages"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      <div className="tr-language-list" key={term}>
        {names.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={target === name}
            onClick={() => onSelectTarget(name)}
          >
            <strong>{name}</strong>
            <span lang={codeFor(name)} dir="auto">
              {nativeNames[name]}
            </span>
            {target === name && <Check aria-hidden="true" />}
          </button>
        ))}
        {!names.length && (
          <p role="status">No matching language. Try another name.</p>
        )}
      </div>

      {targetCode && (
        <small className="it-picker-footnote">
          Tap any translated text in the camera view for Copy, Audio, Save, or Deep Understanding.
        </small>
      )}
    </dialog>
  );
}

function OrbitButtons({active, expanded, actions, activate}) {
  return (
    <div className="tr-planets" inert={!expanded}>
      {actions.map(({icon: Icon, label, title, run, red, pressed, needsCamera}, i) => (
        <button key={i} type="button" className="tr-planet" data-red={red}
          style={{'--i': i, '--angle': (i < 3 ? (i-1)*57 : (i-5)*34)+'deg'}}
          aria-pressed={pressed} aria-label={title || label} disabled={needsCamera && !active}
          onClick={() => activate(run)}>
          <Icon aria-hidden="true" /><span>{label}</span>
        </button>
      ))}
    </div>
  );
}

export default function LiveTranslation({
  capture,
  offline,
  videoRef,
  zoom,
  ratio,
  active,
  target,
  setTarget,
  openReader,
  state,
  setState,
  notice,
}) {
  const hub = useRef(null);
  const [expanded, expand] = useState(false);
  const popover = useRef(null);
  const overlayRef = useRef(null);
  const engineRef = useRef(null);
  const frozenCanvasRef = useRef(null);

  const [sourceLang, setSourceLang] = useState(() => loadTranslatePreferences().sourceLanguage || 'auto');
  const [frozen, setFrozen] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [opacity, setOpacity] = useState(() => loadTranslatePreferences().overlayOpacity ?? 0.92);
  const [fontScale, setFontScale] = useState(() => loadTranslatePreferences().overlayFontScale ?? 1);
  const [selectingRoi, setSelectingRoi] = useState(false);
  const [manualRoi, setManualRoi] = useState(null);
  const [controlsOpen, setControlsOpen] = useState(false);

  const [statusText, setStatusText] = useState('Preparing on-device OCR…');
  const [telemetry, setTelemetry] = useState(null);
  const [modelProgress, setModelProgress] = useState(null);
  const [hasTracks, setHasTracks] = useState(false);

  // Latest values read by engine without tearing down worker/models
  const liveValuesRef = useRef({
    sourceLang,
    targetCode: codeFor(target),
    offline,
    manualRoi,
    ratio,
    zoom,
    frozen,
  });
  useEffect(() => {
    liveValuesRef.current = {
      sourceLang,
      targetCode: codeFor(target),
      offline,
      manualRoi,
      ratio,
      zoom,
      frozen,
    };
  }, [sourceLang, target, offline, manualRoi, ratio, zoom, frozen]);

  const live = state === 'live';
  useEffect(() => {
    if (!expanded && !controlsOpen) return;
    const dismiss = (event) => {
      if (event.type === 'keydown' && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' &&
        (hub.current?.parentElement.contains(event.target) || popover.current?.contains(event.target))) return;
      expand(false);
      setControlsOpen(false);
      if (event.type === 'keydown') hub.current?.focus();
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', dismiss);
    };
  }, [expanded, controlsOpen]);

  // Snapshot the live video frame cleanly onto a still canvas when Freeze Frame is toggled
  const toggleFreeze = () => {
    if (!frozen) {
      const video = videoRef.current;
      const canvas = frozenCanvasRef.current;
      if (video && canvas && video.videoWidth && video.clientWidth) {
        const crop = cameraFrame(
          video.videoWidth,
          video.videoHeight,
          ratio,
          video.clientHeight > video.clientWidth,
          zoom,
        );
        canvas.width = Math.max(1, Math.round(crop.sw));
        canvas.height = Math.max(1, Math.round(crop.sh));
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(
          video,
          crop.sx,
          crop.sy,
          crop.sw,
          crop.sh,
          0,
          0,
          canvas.width,
          canvas.height,
        );
      }
      else return;
      setFrozen(true);
    } else {
      setFrozen(false);
    }
  };

  useEffect(() => {
    const engine = new InstantTranslateEngine({
      getSourceElement: () => (liveValuesRef.current.frozen ? frozenCanvasRef.current : videoRef.current),
      getFrameCrop: (vw, vh) => {
        if (liveValuesRef.current.frozen) {
          return { sx: 0, sy: 0, sw: vw, sh: vh };
        }
        const video = videoRef.current;
        const portrait = video ? video.clientHeight > video.clientWidth : true;
        return cameraFrame(vw, vh, liveValuesRef.current.ratio, portrait, liveValuesRef.current.zoom);
      },
      getSourceLang: () => liveValuesRef.current.sourceLang,
      getTargetLang: () => liveValuesRef.current.targetCode,
      getOffline: () => liveValuesRef.current.offline,
      getManualRoi: () => liveValuesRef.current.manualRoi,
      onTracks: (tracks) => {
        overlayRef.current?.updateTracks(tracks);
      },
      onTracksCommitted: (tracks) => {
        setHasTracks(Boolean(tracks?.length));
      },
      onTelemetry: (next) => setTelemetry(next),
      onStatus: (st) => {
        if (st?.message) setStatusText(st.message);
      },
      onModelProgress: (progress) => {
        setModelProgress(progress && progress.percent < 100 ? progress : null);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [videoRef]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const sync = () => {
      if (live && active && !document.hidden) engine.start();
      else engine.pause();
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [live, active, videoRef]);

  // Re-trigger OCR cleanly when source/target/offline/ROI changes without tearing down worker
  useEffect(() => {
    saveTranslatePreferences({
      sourceLanguage: sourceLang,
      targetLanguage: target,
      overlayOpacity: opacity,
      overlayFontScale: fontScale,
    });
  }, [sourceLang, target, opacity, fontScale]);

  useEffect(() => {
    const engine = engineRef.current;
    engine?.setFrozen(frozen);
    engine?.resetTracks();
    if (!engine?.ready || !engine.running) return;
    const timer = setTimeout(() => engine.triggerOcr(true), 100);
    return () => clearTimeout(timer);
  }, [sourceLang, target, offline, manualRoi, frozen, ratio, zoom]);

  const handleSourceChange = (nextSource) => {
    setSourceLang(nextSource);
  };

  const handleTargetChange = (nextTarget) => {
    setShowOriginal(false);
    setTarget(nextTarget);
    recordRecentLanguage(nextTarget);
    setState('live');
  };

  const handleSwap = () => {
    const swapped = swapTranslateLanguages(sourceLang, target);
    if (!swapped) return;
    setSourceLang(swapped.sourceCode);
    setShowOriginal(false);
    setTarget(swapped.targetName);
  };

  function activate(run) {
    expand(false);
    hub.current?.focus();
    run();
  }

  const actions = [
    {icon: Languages, label: 'Language', title: 'Change language, ' + target, run: () => setState('choose')},
    {icon: live ? Pause : Play, label: live ? 'Pause' : 'Resume', title: live ? 'Pause instant translation' : 'Resume instant translation', run: () => setState(live ? 'paused' : 'live'), red: live},
    {icon: BookOpen, label: 'Reader', title: 'Open reader and saved translations', run: () => openReader(null)},
    {icon: Snowflake, label: frozen ? 'Unfreeze' : 'Freeze', pressed: frozen, run: () => toggleFreeze(), needsCamera: true},
    {icon: Eye, label: showOriginal ? 'Translated' : 'Original', pressed: showOriginal, run: () => setShowOriginal(v => !v)},
    {icon: Crop, label: manualRoi ? 'Clear area' : 'Region', pressed: Boolean(manualRoi || selectingRoi), run: () => {
      if (manualRoi) setManualRoi(null);
      else setSelectingRoi(v => !v);
      setState('live');
    }, needsCamera: true},
    {icon: SlidersHorizontal, label: 'Display', run: () => setControlsOpen(true)},
    {icon: Sparkles, label: 'Explain', title: 'Capture and explain text', run: capture, needsCamera: true},
  ];

  return (
    <>
      {state === 'choose' && (
      <LanguagePicker
        notice={notice}
        source={sourceLang}
        onSelectSource={handleSourceChange}
        target={target}
        onSelectTarget={handleTargetChange}
        onSwap={handleSwap}
        offline={offline}
        close={() => setState('live')}
      />
      )}
      <canvas
        ref={frozenCanvasRef}
        className={`it-frozen-backdrop ${frozen ? 'visible' : ''}`}
        aria-hidden="true"
      />

      {live && active && (
        <LiveTranslationOverlay
          ref={overlayRef}
          target={target}
          showOriginal={showOriginal}
          opacity={opacity}
          fontScale={fontScale}
          selectingRoi={selectingRoi}
          manualRoi={manualRoi}
          onManualRoiChange={setManualRoi}
          onCancelSelectRoi={() => setSelectingRoi(false)}
          animations={telemetry?.animations || 'smooth'}
          onDeepUnderstand={(track) => {
            openReader?.({
              text: track.text,
              translated: track.translated,
              sourceLang: track.sourceLang || sourceLang,
              targetLang: codeFor(target),
            });
          }}
        />
      )}

      {state !== 'choose' && (
        <div className="tr-live" data-open={expanded} role="group" aria-label="Translation controls"
          onTouchStart={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
          <button type="button" className="tr-hub" ref={hub} aria-expanded={expanded}
            aria-label={expanded ? 'Close translation controls' : 'Translation controls, ' + target + (live ? '' : ', paused')}
            data-live={live} onClick={() => {setControlsOpen(false); expand(v => !v);}}>
            {expanded ? <X /> : <Orbit />}
          </button>
          <OrbitButtons active={active} expanded={expanded} actions={actions} activate={activate} />
        </div>
      )}

      {controlsOpen && state !== 'choose' && (
        <div ref={popover}
          className="it-display-popover"
          onTouchStart={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div className="it-popover-head">
            <strong>Translation display</strong>
            <button type="button" aria-label="Close display settings" onClick={()=>setControlsOpen(false)}><X size={18}/></button>
            <span>
              {telemetry?.ready
                ? `${telemetry.backend?.toUpperCase()} · ${telemetry.ocrMs || 0}ms OCR`
                : 'Initializing'}
            </span>
          </div>
          <label className="it-slider-row">
            <span>Overlay opacity</span>
            <input
              type="range"
              min="0.45"
              max="1"
              step="0.05"
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
            />
            <strong>{Math.round(opacity * 100)}%</strong>
          </label>
          <label className="it-slider-row">
            <span>Text size</span>
            <input
              type="range"
              min="0.8"
              max="1.35"
              step="0.05"
              value={fontScale}
              onChange={(e) => setFontScale(Number(e.target.value))}
            />
            <strong>{Math.round(fontScale * 100)}%</strong>
          </label>
          {telemetry && (
            <small className="it-telemetry-note">
              {telemetry.profileName} ({frozen ? 'Frozen' : `Camera ${telemetry.cameraFps ?? '…'} fps · Tracking ${telemetry.measuredFps ?? '…'}/${telemetry.trackingFps} fps`} ·{' '}
              {telemetry.translatorProvider || 'local'})
              {offline ? ' · Offline only' : ''}
            </small>
          )}
        </div>
      )}

      {live && active && (!hasTracks || modelProgress) && (
        <div className="tr-caption" role="status" aria-live="polite">
          <small>
            {modelProgress
              ? `Downloading ${modelProgress.pair} pack: ${modelProgress.percent}%`
              : `${statusText}${offline ? ' · Offline' : ''}`}
          </small>
        </div>
      )}
    </>
  );
}
