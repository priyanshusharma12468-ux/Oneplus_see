import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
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
      aria-labelledby="tr-title"
      onTouchStart={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {notice}
      <div className="tr-line">
        <h2 id="tr-title">
          <Languages aria-hidden="true" />
          InstantTranslate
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
        <label className="it-pair-select">
          <span>From</span>
          <select
            aria-label="Source language"
            value={source}
            onChange={(e) => onSelectSource(e.target.value)}
          >
            <option value="auto">Auto detect</option>
            {Object.entries(languages).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>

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
            onClick={() => {
              recordRecentLanguage(name);
              onSelectTarget(name);
              close();
            }}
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

export default function LiveTranslation({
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
  const toolbar = useRef(null);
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

  useLayoutEffect(() => {
    const bar = toolbar.current;
    const stack = bar?.parentElement?.querySelector('.osee-zoom-stack');
    if (!stack || !bar) return;
    const align = () => {
      const stage = bar.parentElement;
      const center = stack.offsetLeft + stack.offsetWidth / 2;
      bar.style.right = stage.clientWidth - center - 28 + 'px';
      bar.style.bottom = stage.clientHeight - stack.offsetTop + 6 + 'px';
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(stack);
    observer.observe(bar.parentElement);
    return () => observer.disconnect();
  }, [state, active]);

  const live = state === 'live';
  const expanded = !live;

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
    setTarget(nextTarget);
    recordRecentLanguage(nextTarget);
  };

  const handleSwap = () => {
    const swapped = swapTranslateLanguages(sourceLang, target);
    if (!swapped) return;
    setSourceLang(swapped.sourceCode);
    setTarget(swapped.targetName);
  };

  if (state === 'choose') {
    return (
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
    );
  }

  return (
    <>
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

      <div
        ref={toolbar}
        className="tr-live"
        data-open={expanded}
        onTouchStart={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <div className="tr-tools" aria-hidden={!expanded}>
          <button
            type="button"
            disabled={!expanded}
            aria-label={`Change language, ${target}`}
            onClick={() => setState('choose')}
          >
            <Languages />
            {sourceLang === 'auto' ? target : `${sourceLang.toUpperCase()}→${target}`}
          </button>
          <button
            type="button"
            disabled={!expanded}
            aria-label="Open Deep Understanding reader and saved history"
            onClick={() => openReader?.(null)}
          >
            <BookOpen />
          </button>
        </div>
        <button
          type="button"
          className={live ? 'tr-orb live-pause' : 'tr-orb'}
          aria-expanded={expanded}
          aria-label={live ? 'Pause instant translation' : 'Resume instant translation'}
          onClick={() => setState(live ? 'paused' : 'live')}
        >
          {live ? <Pause /> : <Play />}
        </button>
      </div>

      {live && active && (
        <div
          className="it-quick-bar"
          onTouchStart={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="it-pill-btn"
            aria-label={`Languages: ${sourceLang === 'auto' ? 'Auto' : sourceLang} to ${target}`}
            onClick={() => setState('choose')}
          >
            <Languages size={14} />
            <span>
              {sourceLang === 'auto' ? 'Auto' : sourceLang.toUpperCase()} → {target}
            </span>
          </button>

          <button
            type="button"
            className={`it-pill-btn ${frozen ? 'active' : ''}`}
            aria-pressed={frozen}
            aria-label={frozen ? 'Resume live camera feed' : 'Freeze camera frame'}
            onClick={toggleFreeze}
          >
            <Snowflake size={14} />
            <span>{frozen ? 'Unfreeze' : 'Freeze'}</span>
          </button>

          <button
            type="button"
            className={`it-pill-btn ${showOriginal ? 'active' : ''}`}
            aria-pressed={showOriginal}
            aria-label="Toggle original vs translated text"
            onClick={() => setShowOriginal((v) => !v)}
          >
            <Eye size={14} />
            <span>{showOriginal ? 'Translated' : 'Original'}</span>
          </button>

          <button
            type="button"
            className={`it-pill-btn ${selectingRoi || manualRoi ? 'active' : ''}`}
            aria-pressed={selectingRoi}
            aria-label="Select translation region"
            onClick={() => {
              if (manualRoi) {
                setManualRoi(null);
              } else {
                setSelectingRoi((v) => !v);
              }
            }}
          >
            <Crop size={14} />
          </button>

          <button
            type="button"
            className={`it-pill-btn ${controlsOpen ? 'active' : ''}`}
            aria-expanded={controlsOpen}
            aria-label="Overlay settings and Deep Understanding"
            onClick={() => setControlsOpen((v) => !v)}
          >
            <SlidersHorizontal size={14} />
          </button>

          <button
            type="button"
            className="it-pill-btn deep"
            aria-label="Open Deep Understanding Visual Bridge"
            onClick={() => openReader?.(null)}
          >
            <Sparkles size={14} />
            <span>Explain</span>
          </button>
        </div>
      )}

      {controlsOpen && live && active && (
        <div
          className="it-display-popover"
          onTouchStart={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div className="it-popover-head">
            <strong>InstantTranslate Controls</strong>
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
