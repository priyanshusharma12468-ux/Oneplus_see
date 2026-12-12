import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Bookmark,
  Camera,
  Car,
  Check,
  ChevronRight,
  Copy,
  Cpu,
  Crop,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Heart,
  Info,
  Landmark,
  Languages,
  Leaf,
  Lightbulb,
  Loader2,
  MessageSquare,
  Minus,
  Package,
  PawPrint,
  Pill,
  QrCode,
  Share2,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  Utensils,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatedOseeSparkle } from '../components/AnimatedOseeSparkle.jsx';
import { BottomSheet } from '../components/BottomSheet.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { GeminiEdgeGlow } from '../components/GeminiEdgeGlow.jsx';
import { ImageRegionSelector } from '../components/ImageRegionSelector.jsx';
import { MarkdownText } from '../components/MarkdownText.jsx';
import { Modal } from '../components/Modal.jsx';
import { useNotifications } from '../hooks/useNotifications.js';
import { libraryService } from '../services/libraryService.js';
import { SAMPLE_LIBRARY_PREVIEWS } from '../services/mockData.js';
import { scanService } from '../services/scanService.js';
import { generateScanPdfFile } from '../utils/exportScanPdf.js';
import { loadLocalScans, upsertLocalScan } from '../utils/localScans.js';
import { MOTION_EASE } from '../utils/motion.js';
import { LANGUAGE_OPTIONS } from '../utils/oseeOptions.js';
import { loadUserPreferences } from '../utils/preferences.js';
import { decodeQrFromImage, extractSafeHttpUrl } from '../utils/qrDecoder.js';
import {
  loadScanCollections,
  setScanCollectionFlag,
  toggleScanCollectionFlag,
} from '../utils/scanCollections.js';

const MACRO_ICONS = {
  carb: '🌾',
  protein: '🥩',
  fat: '🧈',
  fiber: '🥬',
};

const TILE_PALETTES = ['sky', 'mint', 'amber', 'lavender', 'rose', 'teal'];

const OVERVIEW_EMOJIS = {
  electronics: '💻 Product overview',
  product: '🛍️ Product overview',
  food: '🥗 Food overview',
  medicine: '💊 Medicine overview',
  plant: '🌿 Botanical overview',
  animal: '🐾 Species overview',
  book: '📚 Book & media overview',
  fashion: '👕 Style overview',
  vehicle: '🚗 Vehicle overview',
  landmark: '🏛️ Landmark overview',
  document: '📄 Document overview',
  code: '📱 Code & link overview',
  object: '📦 Object overview',
  general: '✨ Visual overview',
};

function resolveQuickBuyInfo(scan) {
  if (scan?.buyInfo?.availableOnline && Array.isArray(scan.buyInfo.links) && scan.buyInfo.links.length > 0) {
    return scan.buyInfo;
  }
  const cat = (scan?.category || '').toLowerCase();
  const buyableCats = new Set(['product', 'electronics', 'fashion', 'book', 'medicine']);
  const title = (scan?.title || '').trim();
  if (!buyableCats.has(cat) || !title || /^(blank|solid |visual |sample|selfie)/i.test(title)) {
    return null;
  }
  const encoded = encodeURIComponent(title);
  return {
    availableOnline: true,
    productName: title,
    searchQuery: title,
    estimatedPrice: null,
    links: [
      { store: 'Amazon', label: 'Buy on Amazon', url: `https://www.amazon.in/s?k=${encoded}`, kind: 'search' },
      { store: 'Flipkart', label: 'Buy on Flipkart', url: `https://www.flipkart.com/search?q=${encoded}`, kind: 'search' },
      { store: 'Google Shopping', label: 'Compare Prices', url: `https://www.google.com/search?tbm=shop&q=${encoded}`, kind: 'search' },
    ],
  };
}

const CATEGORY_META = {
  food: {
    sheetClass: 'osee-sheet--food',
    sheetTitle: 'Nutrition analysis',
    label: 'Food & Nutrition',
    icon: Utensils,
    chipBg: '#fef3c7',
    chipColor: '#92400e',
  },
  plant: {
    sheetClass: 'osee-sheet--plant',
    sheetTitle: 'Botanical encyclopedia',
    label: 'Plant',
    icon: Leaf,
    chipBg: '#dcfce7',
    chipColor: '#166534',
  },
  animal: {
    sheetClass: 'osee-sheet--stone',
    sheetTitle: 'Wildlife encyclopedia',
    label: 'Animal',
    icon: PawPrint,
    chipBg: '#fef3c7',
    chipColor: '#78350f',
  },
  medicine: {
    sheetClass: 'osee-sheet--medicine',
    sheetTitle: 'Health & Medicine',
    label: 'Medicine & Health',
    icon: Pill,
    chipBg: '#ccfbf1',
    chipColor: '#115e59',
  },
  electronics: {
    sheetClass: 'osee-sheet--cool',
    sheetTitle: 'Tech & Electronics',
    label: 'Electronics',
    icon: Cpu,
    chipBg: '#dbeafe',
    chipColor: '#1e40af',
  },
  book: {
    sheetClass: 'osee-sheet--book',
    sheetTitle: 'Books & Media',
    label: 'Book & Media',
    icon: BookOpen,
    chipBg: '#ede9fe',
    chipColor: '#5b21b6',
  },
  fashion: {
    sheetClass: 'osee-sheet--fashion',
    sheetTitle: 'Style & Apparel',
    label: 'Fashion & Care',
    icon: Shirt,
    chipBg: '#ffe4e6',
    chipColor: '#9f1239',
  },
  vehicle: {
    sheetClass: 'osee-sheet--cool',
    sheetTitle: 'Vehicle Guide',
    label: 'Vehicle',
    icon: Car,
    chipBg: '#e0f2fe',
    chipColor: '#075985',
  },
  landmark: {
    sheetClass: 'osee-sheet--landmark',
    sheetTitle: 'Place & Landmark',
    label: 'Landmark',
    icon: Landmark,
    chipBg: '#ffedd5',
    chipColor: '#9a3412',
  },
  document: {
    sheetClass: 'osee-sheet--cool',
    sheetTitle: 'Document scan',
    label: 'Document',
    icon: FileText,
    chipBg: '#e0e7ff',
    chipColor: '#3730a3',
  },
  code: {
    sheetClass: 'osee-sheet--cool',
    sheetTitle: 'Code & Label',
    label: 'QR / Barcode',
    icon: QrCode,
    chipBg: '#cffafe',
    chipColor: '#155e75',
  },
  product: {
    sheetClass: 'osee-sheet--cool',
    sheetTitle: 'Product guide',
    label: 'Product',
    icon: Package,
    chipBg: '#dbeafe',
    chipColor: '#1e3a8a',
  },
  object: {
    sheetClass: 'osee-sheet--stone',
    sheetTitle: 'Object encyclopedia',
    label: 'Object',
    icon: Sparkles,
    chipBg: '#f3f4f6',
    chipColor: '#374151',
  },
  general: {
    sheetClass: 'osee-sheet--stone',
    sheetTitle: 'Object encyclopedia',
    label: 'Visual Match',
    icon: Sparkles,
    chipBg: '#f3f4f6',
    chipColor: '#374151',
  },
};

function getCategoryMeta(category) {
  return CATEGORY_META[(category || '').toLowerCase()] || CATEGORY_META.general;
}

function deriveNutritionProfile(scan) {
  if (scan.nutritionProfile) return scan.nutritionProfile;

  const details = Array.isArray(scan.details) ? scan.details : [];
  const findVal = (needle) =>
    details.find((d) => d.label?.toLowerCase().includes(needle))?.value || '';

  const calRaw = findVal('calor');
  const calNum = calRaw.match(/\d+(?:-\d+)?/)?.[0] || '~';
  const ingredientsRaw = findVal('ingredient');
  const ingredients = ingredientsRaw
    ? ingredientsRaw.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    caloriesValue: calNum,
    caloriesUnit: calRaw.includes('100') ? 'kcal/100 g' : 'kcal (approx.)',
    ingredients,
    levels: [
      {
        name: 'Carbohydrate',
        level: findVal('carb') ? 'Moderate' : 'Low',
        segments: findVal('carb') ? 3 : 1,
        iconKey: 'carb',
        estimate: findVal('carb') || undefined,
      },
      {
        name: 'Protein',
        level: findVal('protein') ? 'Moderate' : 'Low',
        segments: findVal('protein') ? 3 : 1,
        iconKey: 'protein',
        estimate: findVal('protein') || undefined,
      },
      {
        name: 'Fat',
        level: findVal('fat') ? 'Low' : 'None',
        segments: findVal('fat') ? 2 : 0,
        iconKey: 'fat',
        estimate: findVal('fat') || undefined,
      },
      {
        name: 'Dietary fiber',
        level: 'Moderate',
        segments: 2,
        iconKey: 'fiber',
      },
    ],
    highlights: [],
    healthTips: [scan.summary],
  };
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function ResultsPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { notify } = useNotifications();

  const sampleMatch = id ? SAMPLE_LIBRARY_PREVIEWS.find((item) => item.id === id) : null;
  const localMatch = id
    ? loadLocalScans().find((item) => item.id === id || item.scanId === id)
    : null;
  const initialScan = location.state?.scan || localMatch || sampleMatch || null;
  const needsRemoteFetch = Boolean(id && !initialScan);

  const [fetchedScan, setFetchedScan] = useState(null);
  const [loading, setLoading] = useState(needsRemoteFetch);
  const [fetchError, setFetchError] = useState(null);
  const [collections, setCollections] = useState(() => loadScanCollections());
  const [prefs] = useState(() => loadUserPreferences());
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [copiedOcr, setCopiedOcr] = useState(false);
  const [copiedQr, setCopiedQr] = useState(false);
  const [copiedTrans, setCopiedTrans] = useState(false);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [reScanning, setReScanning] = useState(false);
  const [stageLabel, setStageLabel] = useState('Analyzing selection...');
  const [decodedQrState, setDecodedQrState] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [translationState, setTranslationState] = useState(null);
  const [translateSheetOpen, setTranslateSheetOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const scan = initialScan || fetchedScan;
  const currentScanKey = scan?.scanId || scan?.id || id || 'default';
  const isSaved = collections.saved.includes(currentScanKey);
  const isLiked = collections.liked.includes(currentScanKey);
  const isImportant = collections.important.includes(currentScanKey);
  const decodedQr =
    scan?.detectedQr || (decodedQrState?.scanKey === currentScanKey ? decodedQrState.qr : null);
  const translationResult =
    translationState?.scanKey === currentScanKey ? translationState.data : null;

  useEffect(() => {
    if (!needsRemoteFetch) return undefined;
    let active = true;
    scanService
      .getScan(id)
      .then((res) => {
        if (active) {
          setFetchedScan(res.scan);
          setFetchError(null);
        }
      })
      .catch((err) => {
        if (active) setFetchError(err.message || 'Unable to load analysis result.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, needsRemoteFetch]);

  // Auto-decode any QR code inside scan.imageUrl if not already attached
  useEffect(() => {
    if (scan?.detectedQr || !scan?.imageUrl) {
      return undefined;
    }

    let active = true;
    decodeQrFromImage(scan.imageUrl).then((qr) => {
      if (active && qr) {
        setDecodedQrState({ scanKey: currentScanKey, qr });
      }
    });
    return () => {
      active = false;
    };
  }, [scan, currentScanKey]);

  const handleSave = async () => {
    if (!scan || scan.isSample) return;
    if (isSaved) {
      setCollections(setScanCollectionFlag(currentScanKey, 'saved', false));
      return;
    }
    try {
      await libraryService.saveScan({ scanId: currentScanKey }).catch(() => {});
      setCollections(setScanCollectionFlag(currentScanKey, 'saved', true));
    } catch (err) {
      notify({ title: 'Save failed', message: err.message, type: 'error' });
    }
  };

  const handleToggleLike = () => {
    if (!scan || scan.isSample) return;
    const { collections: next } = toggleScanCollectionFlag(currentScanKey, 'liked');
    setCollections(next);
  };

  const handleToggleImportant = () => {
    if (!scan || scan.isSample) return;
    const { collections: next } = toggleScanCollectionFlag(currentScanKey, 'important');
    setCollections(next);
  };

  const handleSharePdf = async (downloadOnly = false) => {
    if (!scan || exportingPdf) return;
    setExportingPdf(true);
    try {
      const { blob, file, fileName } = await generateScanPdfFile(scan, {
        qrInfo: effectiveQr,
        translatedText: translationResult,
      });

      if (!downloadOnly && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${scan.title} — OSee AI`,
          text: scan.summary,
          files: [file],
        });
        setShareSheetOpen(false);
        return;
      }

      triggerDownload(blob, fileName);
      setShareSheetOpen(false);
      notify({
        title: 'PDF saved',
        message: `${fileName} includes the image and formatted details.`,
        type: 'success',
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        notify({ title: 'PDF export failed', message: err?.message || 'Unable to export PDF.', type: 'error' });
      }
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCopySummary = async () => {
    if (!scan) return;
    const shareText = `${scan.title}\n\n${scan.summary}${
      effectiveQr?.rawValue ? `\n\nDecoded link: ${effectiveQr.rawValue}` : ''
    }${translationResult?.translated ? `\n\nTranslation (${translationResult.targetLanguage}):\n${translationResult.translated}` : ''}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setShareSheetOpen(false);
      notify({ title: 'Copied to clipboard', type: 'success' });
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyText = async (text, setter) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleTranslate = async (targetLanguage) => {
    if (!scan || translating) return;
    const sourceText = extractedTextItem?.value || scan.summary;
    if (!sourceText) return;

    setTranslating(true);
    try {
      const res = await scanService.translateText({
        text: sourceText,
        targetLanguage,
      });
      setTranslationState({
        scanKey: currentScanKey,
        data: {
          targetLanguage: res.targetLanguage || targetLanguage,
          translated: res.translatedText || '',
        },
      });
    } catch (err) {
      notify({ title: 'Translation failed', message: err.message, type: 'error' });
    } finally {
      setTranslating(false);
    }
  };

  if (loading) {
    return (
      <div className="osee-desktop-stage">
        <div
          className="osee-mobile-viewport"
          style={{
            background: '#1c1b18',
            padding: 20,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AnimatedOseeSparkle size={54} label="Loading..." subtleText />
        </div>
      </div>
    );
  }

  if (fetchError || !scan) {
    return (
      <div className="osee-desktop-stage">
        <div className="osee-mobile-viewport" style={{ background: 'var(--bg-page)', padding: 20, justifyContent: 'center' }}>
          <EmptyState
            icon={Info}
            title="Analysis not available"
            description={fetchError || 'Capture or upload an image to view OSee AI insights.'}
            action={
              <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
                Open Scanner
              </button>
            }
          />
        </div>
      </div>
    );
  }

  const categoryLower = (scan.category || 'general').toLowerCase();
  const comparison = scan.comparison || null;
  const isCompare = Boolean(comparison);
  const isFood = !isCompare && categoryLower === 'food';
  const isMedicine = !isCompare && categoryLower === 'medicine';
  const isCode = !isCompare && categoryLower === 'code';
  const meta = getCategoryMeta(categoryLower);
  const CategoryIcon = isCompare ? ArrowLeftRight : meta.icon;
  const overviewHeading = OVERVIEW_EMOJIS[categoryLower] || OVERVIEW_EMOJIS.general;
  const quickBuyInfo = isCompare ? null : resolveQuickBuyInfo(scan);

  const details = Array.isArray(scan.details) ? scan.details : [];
  const extractedTextItem = details.find((d) => d.kind === 'ocr' && d.label === 'Extracted Text');
  const encyclopediaTiles = details
    .filter((d) => d.kind !== 'ocr' && d.kind !== 'nutrition')
    .slice(0, 6);
  const ocrFields = details.filter((d) => d.kind === 'ocr' && d.label !== 'Extracted Text').slice(0, 4);
  const displayTiles = encyclopediaTiles.length > 0 ? encyclopediaTiles : ocrFields;

  const practicalTips = Array.isArray(scan.practicalTips) ? scan.practicalTips : [];
  const safetyPrecautions = Array.isArray(scan.safetyPrecautions) ? scan.safetyPrecautions : [];
  const nutrition = isFood ? deriveNutritionProfile(scan) : null;

  // Fallback URL detection from OCR text if jsQR didn't find a matrix
  const fallbackOcrUrl = !decodedQr
    ? extractSafeHttpUrl(extractedTextItem?.value || '')
    : null;
  const effectiveQr =
    decodedQr ||
    (fallbackOcrUrl ? { rawValue: fallbackOcrUrl, format: 'url', url: fallbackOcrUrl } : null);

  return (
    <div className="osee-desktop-stage">
      <div className="osee-mobile-viewport">
        <div className="osee-result-scroll">
          {/* Top Backdrop Peek + Corner Thumbnail */}
          <div className="osee-result-backdrop">
            {scan.imageUrl && (
              <img
                src={scan.imageUrl}
                alt=""
                aria-hidden="true"
                className="osee-result-backdrop-img"
              />
            )}
            {scan.imageUrl && (
              <button
                type="button"
                className="osee-result-mini-thumb"
                onClick={() => setPhotoModalOpen(true)}
                aria-label="View original scanned photo"
              >
                <img src={scan.imageUrl} alt={scan.title} />
              </button>
            )}
          </div>

          {/* Sliding Adaptive Pastel Sheet */}
          <motion.div
            className={`osee-result-sheet ${meta.sheetClass}`}
            initial={prefersReducedMotion ? false : { y: 42, opacity: 0.92 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.28, ease: MOTION_EASE }}
          >
            {/* Header Row: Off | Category Mode Title | Share */}
            <header className="osee-sheet-header">
              <button
                type="button"
                className="osee-glass-pill"
                onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              >
                Off
              </button>

              <div className="osee-sheet-title">
                {isCompare ? 'Smart Comparison' : meta.sheetTitle}
              </div>

              <button type="button" className="osee-glass-pill" onClick={() => setShareSheetOpen(true)}>
                Share
              </button>
            </header>

            {/* Sticker Cutout Hero + Tilted Title Banner */}
            <section className="osee-sticker-hero">
              {isCompare && scan.secondImageUrl && scan.imageUrl ? (
                <div className="osee-compare-hero-pair">
                  <div className="osee-sticker-frame osee-sticker-frame--pair">
                    <img src={scan.imageUrl} alt={comparison.itemA?.name || 'Item A'} />
                    <span className="osee-compare-frame-tag">A</span>
                  </div>
                  <span className="osee-compare-vs-badge">VS</span>
                  <div className="osee-sticker-frame osee-sticker-frame--pair">
                    <img src={scan.secondImageUrl} alt={comparison.itemB?.name || 'Item B'} />
                    <span className="osee-compare-frame-tag">B</span>
                  </div>
                </div>
              ) : (
                scan.imageUrl && (
                  <div className="osee-sticker-frame">
                    <img src={scan.imageUrl} alt={scan.title} />
                  </div>
                )
              )}

              <div className="osee-sticker-label">
                <h1>{scan.title}</h1>
              </div>

              {scan.isSample && (
                <span className="osee-sample-pill">
                  Sample OSee Preview
                </span>
              )}
            </section>

            {/* Content Cards Stack */}
            <div className="osee-cards-stack">
              {isCompare && comparison && (
                <>
                  {/* Comparison Verdict Card */}
                  <section className="osee-card">
                    <div className="osee-meta-strip">
                      <span
                        className="osee-category-chip"
                        style={{ background: '#ede9fe', color: '#5b21b6' }}
                      >
                        <ArrowLeftRight size={12} />
                        <span>{comparison.comparisonType || 'Comparison'}</span>
                      </span>
                      {comparison.winnerSide !== 'tie' && comparison.winnerName && (
                        <span className="osee-compare-winner-pill">
                          <Trophy size={12} />
                          <span>Winner: {comparison.winnerName}</span>
                        </span>
                      )}
                    </div>

                    <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                      ⚖️ Verdict &amp; takeaway
                    </h2>
                    <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--text-primary)', fontWeight: 550 }}>
                      {comparison.verdict}
                    </p>
                    {scan.summary && scan.summary !== comparison.verdict && (
                      <p style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--text-secondary)', marginTop: 8 }}>
                        {scan.summary}
                      </p>
                    )}
                  </section>

                  {/* Side-by-Side Comparison Metrics */}
                  {Array.isArray(comparison.metrics) && comparison.metrics.length > 0 && (
                    <section className="osee-card">
                      <div className="osee-card-kicker">{comparison.comparisonType || 'Side by side'} · {comparison.metrics.length} criteria</div>
                      {comparison.metrics.some(row => row.itemA === 'Unknown' || row.itemB === 'Unknown') && (
                        <p className="osee-compare-hint">For missing details, try Two Frame with a clear photo of each label or spec sheet.</p>
                      )}
                      <div className="osee-compare-table">
                        <div className="osee-compare-row osee-compare-row--head">
                          <span className="osee-compare-feature">Criteria</span>
                          <span className="osee-compare-colhead">A · {comparison.itemA?.name}</span>
                          <span className="osee-compare-colhead">B · {comparison.itemB?.name}</span>
                        </div>
                        {comparison.metrics.map((row, idx) => (
                          <div key={`${row.feature}-${idx}`} className="osee-compare-row">
                            <span className="osee-compare-feature">{row.feature}</span>
                            <span className={`osee-compare-cell ${row.winner === 'A' ? 'winner' : ''}`}>
                              {row.itemA}
                            </span>
                            <span className={`osee-compare-cell ${row.winner === 'B' ? 'winner' : ''}`}>
                              {row.itemB}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Pros & Cons Cards for Item A and Item B */}
                  <div className="osee-compare-proscons-grid">
                    {[
                      { key: 'A', item: comparison.itemA, isWin: comparison.winnerSide === 'A' },
                      { key: 'B', item: comparison.itemB, isWin: comparison.winnerSide === 'B' },
                    ].map(({ key, item, isWin }) => (
                      <section key={key} className={`osee-card osee-compare-item-card ${isWin ? 'winner' : ''}`}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span className={`osee-compare-letter osee-compare-letter--${key}`}>
                              {key}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.25 }}>
                                {item?.name || `Item ${key}`}
                              </h3>
                              {item?.subtitle && (
                                <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </div>
                          {item?.score && (
                            <span className="osee-confidence-chip" style={{ flexShrink: 0 }}>
                              {item.score}
                            </span>
                          )}
                        </div>

                        {item?.pros?.length > 0 && (
                          <div style={{ marginTop: 8 }}>
                            <div className="osee-pros-heading">Pros</div>
                            <ul className="osee-pro-list">
                              {item.pros.map((pro, idx) => (
                                <li key={idx}>
                                  <Check size={13} style={{ flexShrink: 0, marginTop: 3 }} />
                                  <span>{pro}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {item?.cons?.length > 0 && (
                          <div style={{ marginTop: 10 }}>
                            <div className="osee-cons-heading">Cons</div>
                            <ul className="osee-con-list">
                              {item.cons.map((con, idx) => (
                                <li key={idx}>
                                  <Minus size={13} style={{ flexShrink: 0, marginTop: 3 }} />
                                  <span>{con}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {item?.bestFor && (
                          <div className="osee-bestfor-chip">
                            <strong>Best for:</strong> {item.bestFor}
                          </div>
                        )}
                      </section>
                    ))}
                  </div>

                  {practicalTips.length > 0 && (
                    <section className="osee-card">
                      <h2 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>
                        💡 Choosing tips
                      </h2>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {practicalTips.map((tip, idx) => (
                          <div key={idx} className="osee-tip-box">
                            <Lightbulb size={15} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
                            <span>{tip}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
              {/* QR / Website Action Card (shown whenever QR decoded or Code category scanned) */}
              {(effectiveQr || isCode) && (
                <section className="osee-card osee-card--qr">
                  <div className="osee-meta-strip" style={{ marginBottom: 8 }}>
                    <span className="osee-category-chip" style={{ background: '#cffafe', color: '#155e75' }}>
                      <QrCode size={12} />
                      <span>{effectiveQr ? 'Decoded Code' : 'QR / Barcode Scanner'}</span>
                    </span>
                  </div>

                  {effectiveQr ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="osee-qr-box">
                        {effectiveQr.rawValue}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {effectiveQr.url && (
                          <a
                            href={effectiveQr.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-primary"
                            style={{ flex: 1, minHeight: 40, borderRadius: 9999, fontSize: 13.5 }}
                          >
                            <ExternalLink size={15} />
                            <span>Open Website</span>
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: 40, borderRadius: 9999, fontSize: 13 }}
                          onClick={() => handleCopyText(effectiveQr.rawValue, setCopiedQr)}
                        >
                          {copiedQr ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copiedQr ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        Could not read the QR pattern from the full frame. Crop tightly around the QR square to decode and open its link.
                      </p>
                      {scan.imageUrl && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: 38, borderRadius: 9999, fontSize: 13 }}
                          onClick={() => setCropperOpen(true)}
                        >
                          <Crop size={14} />
                          <span>Crop around QR code</span>
                        </button>
                      )}
                    </div>
                  )}
                </section>
              )}

              {isCompare ? null : isFood && nutrition ? (
                <>
                  {/* Card 1: Calorie Estimate + Pastel Ingredient Chips */}
                  <section className="osee-card osee-card--food-cal">
                    <div className="osee-meta-strip">
                      <span
                        className="osee-category-chip"
                        style={{ background: meta.chipBg, color: meta.chipColor }}
                      >
                        <CategoryIcon size={12} />
                        <span>{meta.label}</span>
                      </span>
                      {typeof scan.confidence === 'number' && (
                        <span className="osee-confidence-chip">
                          {Math.round(scan.confidence * 100)}% match
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                      <Flame size={24} color="#f97316" fill="#fb923c" style={{ alignSelf: 'center' }} />
                      <span style={{ fontSize: 30, fontWeight: 750, letterSpacing: '-0.025em' }}>
                        ≈ {nutrition.caloriesValue}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-secondary)' }}>
                        {nutrition.caloriesUnit}
                      </span>
                    </div>

                    {nutrition.ingredients?.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                        {nutrition.ingredients.map((item, idx) => (
                          <span key={item} className={`osee-tag-chip osee-tag-chip--${idx % 6}`}>
                            {item}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Card 2: Nutrition Level (5-Segment Bars) */}
                  {nutrition.levels?.length > 0 && (
                    <section className="osee-card">
                      <div className="osee-card-kicker">Nutrition level</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        {nutrition.levels.map((macro) => (
                          <div key={macro.name} className="osee-macro-row">
                            <div className="osee-macro-header">
                              <span className="osee-macro-name">
                                <span aria-hidden="true">{MACRO_ICONS[macro.iconKey] || '🍽️'}</span>
                                <span>{macro.name}</span>
                              </span>
                              <span className="osee-macro-level">
                                {macro.level}
                                {macro.estimate ? ` · ${macro.estimate}` : ''}
                              </span>
                            </div>

                            <div className="osee-macro-segments" aria-label={`${macro.name}: ${macro.level}`}>
                              {[0, 1, 2, 3, 4].map((index) => (
                                <span
                                  key={index}
                                  className={`osee-macro-seg ${index < (macro.segments ?? 0) ? 'active' : ''}`}
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Card 3: Nutritional Highlights */}
                  {nutrition.highlights?.length > 0 && (
                    <section className="osee-card osee-card--food-hl">
                      <div className="osee-card-kicker">Nutritional highlights</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {nutrition.highlights.map((hl) => (
                          <div key={hl.title} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div>
                              <span className="osee-tag-chip osee-tag-chip--1" style={{ fontSize: 12.5 }}>
                                🥬 {hl.badge}
                              </span>
                            </div>
                            <h2 style={{ fontSize: 16, fontWeight: 700 }}>{hl.title}</h2>
                            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                              {hl.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Card 4: Health Tips */}
                  {nutrition.healthTips?.length > 0 && (
                    <section className="osee-card">
                      <div className="osee-card-kicker">Health tips</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {nutrition.healthTips.map((tip, idx) => (
                          <div key={idx} className="osee-tip-box osee-tip-box--amber">
                            <Lightbulb size={15} color="#d97706" style={{ flexShrink: 0, marginTop: 2 }} />
                            <span>{tip}</span>
                          </div>
                        ))}
                      </div>
                      <p style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 12 }}>
                        All nutrition figures are approximate visual estimates.
                      </p>
                    </section>
                  )}
                </>
              ) : (
                <>
                  {/* Card 1: Category Strip + Mature Overview + Light Pastel Attribute Boxes */}
                  <section className="osee-card">
                    <div className="osee-meta-strip">
                      <span
                        className="osee-category-chip"
                        style={{ background: meta.chipBg, color: meta.chipColor }}
                      >
                        <CategoryIcon size={12} />
                        <span>{meta.label}</span>
                      </span>
                      {typeof scan.confidence === 'number' && (
                        <span className="osee-confidence-chip">
                          {Math.round(scan.confidence * 100)}% match
                        </span>
                      )}
                    </div>

                    <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                      {overviewHeading}
                    </h2>

                    <div style={{ color: 'var(--text-primary)' }}>
                      <MarkdownText content={scan.summary} />
                    </div>

                    {displayTiles.length > 0 && (
                      <div className="osee-attr-grid">
                        {displayTiles.map((item, idx) => {
                          const tone = TILE_PALETTES[idx % TILE_PALETTES.length];
                          return (
                            <div
                              key={`${item.label}-${idx}`}
                              className={`osee-attr-tile osee-attr-tile--${tone}`}
                            >
                              <div className="osee-attr-label-row">
                                <span className="osee-attr-dot" aria-hidden="true" />
                                <span className="osee-attr-label">{item.label}</span>
                              </div>
                              <span className="osee-attr-value">{item.value}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Quick Buy Online Card */}
                  {quickBuyInfo && (
                    <section id="osee-quick-buy-card" className="osee-card">
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          marginBottom: 10,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <ShoppingBag size={16} color="#ea580c" />
                          <h2 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                            🛍️ Quick Buy online
                          </h2>
                        </div>
                        {quickBuyInfo.estimatedPrice && (
                          <span className="osee-category-chip osee-price-chip">
                            {quickBuyInfo.estimatedPrice}
                          </span>
                        )}
                      </div>

                      <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.4 }}>
                        Shop <strong>{quickBuyInfo.productName}</strong> from trusted online stores:
                      </p>

                      <div className="osee-buy-links-list">
                        {quickBuyInfo.links.map((link) => (
                          <a
                            key={`${link.store}-${link.url}`}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="osee-buy-link-btn"
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <ShoppingBag size={14} />
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {link.label}
                              </span>
                            </span>
                            <ExternalLink size={14} style={{ flexShrink: 0 }} />
                          </a>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Practical Care & Usage Tips Card */}
                  {practicalTips.length > 0 && (
                    <section className="osee-card">
                      <h2 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>
                        🛠️ Usage &amp; practical insights
                      </h2>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {practicalTips.map((tip, idx) => (
                          <div key={idx} className="osee-tip-box">
                            <Lightbulb size={15} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
                            <span>{tip}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Safety Precautions / Medicine Advisory Card */}
                  {(safetyPrecautions.length > 0 || isMedicine) && (
                    <section className="osee-card">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                        <AlertTriangle size={17} color="#d97706" fill="#fef08a" />
                        <h2 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {isMedicine ? '🛡️ Medical & safety notice' : '🛡️ Safety & maintenance advice'}
                        </h2>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {isMedicine && (
                          <div className="osee-safety-box">
                            <strong style={{ color: '#f59e0b' }}>Verify packaging: </strong>
                            Always read the printed dosage label and consult a doctor or pharmacist before use.
                          </div>
                        )}
                        {safetyPrecautions.map((item, idx) => (
                          <div key={idx} className="osee-safety-box">
                            <strong style={{ color: 'var(--text-primary)' }}>{item.title}: </strong>
                            {item.description}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Extracted OCR / Translated Text Card */}
                  {extractedTextItem && (
                    <section className="osee-card">
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 10,
                        }}
                      >
                        <div className="osee-card-kicker" style={{ marginBottom: 0 }}>
                          {scan.translationMeta
                            ? `Translated (${scan.translationMeta.label})`
                            : 'Extracted text'}
                        </div>
                        <button
                          type="button"
                          className="osee-tag-chip osee-tag-chip--0"
                          style={{ gap: 5, padding: '4px 10px', fontSize: 12 }}
                          onClick={() => handleCopyText(extractedTextItem.value, setCopiedOcr)}
                        >
                          {copiedOcr ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedOcr ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <div className="osee-ocr-box">
                        <pre
                          style={{
                            fontFamily: 'var(--font-sans)',
                            whiteSpace: 'pre-wrap',
                            fontSize: 13.5,
                            lineHeight: 1.55,
                            color: 'var(--text-primary)',
                          }}
                        >
                          {extractedTextItem.value}
                        </pre>
                      </div>
                    </section>
                  )}
                </>
              )}

              {/* Translate to Hindi / English / Other Language Card */}
              <section className="osee-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Languages size={15} color="#7c3aed" />
                    <span className="osee-card-kicker" style={{ marginBottom: 0 }}>
                      Translate {extractedTextItem ? 'text' : 'summary'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="osee-translate-all-btn"
                    onClick={() => setTranslateSheetOpen(true)}
                    style={{
                      fontSize: 12,
                      fontWeight: 650,
                    }}
                  >
                    <span>All languages</span>
                    <ChevronRight size={13} />
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {LANGUAGE_OPTIONS.slice(0, 4).map((lang, idx) => (
                    <button
                      key={lang.id}
                      type="button"
                      disabled={translating}
                      onClick={() => handleTranslate(lang.id)}
                      className={`osee-tag-chip osee-tag-chip--${(idx + 3) % 6}`}
                      style={{
                        border:
                          translationResult?.targetLanguage === lang.id
                            ? '1.5px solid #7c3aed'
                            : '1px solid transparent',
                      }}
                    >
                      {lang.native} ({lang.code})
                    </button>
                  ))}
                </div>

                {translating && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 13, color: 'var(--text-tertiary)' }}>
                    <Loader2 size={14} className="spin-icon" />
                    <span>Translating...</span>
                  </div>
                )}

                {translationResult?.translated && !translating && (
                  <div className="osee-translation-box">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span className="osee-translation-lang">
                        {translationResult.targetLanguage}
                      </span>
                      <button
                        type="button"
                        className="osee-translation-copy"
                        onClick={() => handleCopyText(translationResult.translated, setCopiedTrans)}
                        style={{ fontSize: 11.5 }}
                      >
                        {copiedTrans ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedTrans ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p style={{ fontSize: 14, lineHeight: 1.58, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                      {translationResult.translated}
                    </p>
                  </div>
                )}
              </section>

              {/* Grounding Sources (if any) */}
              {Array.isArray(scan.sources) && scan.sources.length > 0 && (
                <section className="osee-card">
                  <div className="osee-card-kicker">Sources & verification</div>
                  <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {scan.sources.map((src, idx) => (
                      <li
                        key={`${src.title}-${idx}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 13,
                        }}
                      >
                        <span style={{ color: 'var(--text-primary)' }}>{src.title}</span>
                        {src.url && (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: 'var(--accent-lens)', flexShrink: 0 }}
                            aria-label={`Open ${src.title}`}
                          >
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Quick Follow-Up Questions */}
              {Array.isArray(scan.suggestedQuestions) && scan.suggestedQuestions.length > 0 && (
                <section className="osee-card">
                  <div className="osee-card-kicker">Ask follow-up</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {scan.suggestedQuestions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        className="osee-followup-btn"
                        onClick={() =>
                          navigate(
                            `/chat?scanId=${encodeURIComponent(scan.scanId || scan.id)}&q=${encodeURIComponent(
                              question
                            )}&auto=1`
                          )
                        }
                      >
                        <span>{question}</span>
                        <ChevronRight size={15} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </motion.div>
        </div>

        {/* Floating Bottom Pill Bar */}
        <div className="osee-floating-actions">
          <button
            type="button"
            className="btn btn-primary"
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 38,
              padding: '0 12px',
              borderRadius: 9999,
              fontSize: 13,
              gap: 6,
            }}
            onClick={() => navigate(`/chat?scanId=${encodeURIComponent(scan.scanId || scan.id)}`)}
          >
            <MessageSquare size={14} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Ask AI
            </span>
          </button>

          {quickBuyInfo && (
            <button
              type="button"
              className="osee-action-circle osee-action-circle--buy"
              onClick={() => {
                document.getElementById('osee-quick-buy-card')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }}
              aria-label="Quick Buy online"
              title="Quick Buy"
            >
              <ShoppingBag size={16} />
            </button>
          )}

          {!scan.isSample && (
            <>
              <button
                type="button"
                className={`osee-action-circle ${isSaved ? 'osee-action-circle--saved' : ''}`}
                onClick={handleSave}
                aria-label={isSaved ? 'Remove from Saved' : 'Save to history'}
                title={isSaved ? 'Saved' : 'Save'}
              >
                <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                className={`osee-action-circle ${isLiked ? 'osee-action-circle--liked' : ''}`}
                onClick={handleToggleLike}
                aria-label={isLiked ? 'Unlike scan' : 'Like scan'}
                title={isLiked ? 'Liked' : 'Like'}
              >
                <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                className={`osee-action-circle ${isImportant ? 'osee-action-circle--star' : ''}`}
                onClick={handleToggleImportant}
                aria-label={isImportant ? 'Unmark important' : 'Mark important'}
                title={isImportant ? 'Important' : 'Mark important'}
              >
                <Star size={16} fill={isImportant ? 'currentColor' : 'none'} />
              </button>
            </>
          )}

          {scan.imageUrl && (
            <button
              type="button"
              className="osee-action-circle osee-action-circle--lg"
              onClick={() => setCropperOpen(true)}
              aria-label="Select specific part of image"
              title="Select specific part"
            >
              <Crop size={17} />
            </button>
          )}

          <button
            type="button"
            className="osee-action-circle osee-action-circle--lg"
            onClick={() => navigate('/')}
            aria-label="New scan"
          >
            <Camera size={17} />
          </button>
        </div>

        {/* Compact All Languages Translation Modal */}
        <Modal
          open={translateSheetOpen}
          onClose={() => setTranslateSheetOpen(false)}
          title="Translate to Language"
        >
          <div className="osee-lang-grid">
            {LANGUAGE_OPTIONS.map((lang) => {
              const active = translationResult?.targetLanguage === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  disabled={translating}
                  className={`osee-lang-card ${active ? 'active' : ''}`}
                  onClick={() => {
                    setTranslateSheetOpen(false);
                    handleTranslate(lang.id);
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: lang.bg,
                      color: lang.color,
                      fontSize: 11,
                      fontWeight: 750,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {lang.code}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 650,
                        color: 'var(--text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {lang.id}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {lang.native}
                    </div>
                  </div>
                  {active && <Check size={14} color="#7c3aed" />}
                </button>
              );
            })}
          </div>
        </Modal>

        {/* Share PDF & Summary Bottom Sheet */}
        <BottomSheet
          open={shareSheetOpen}
          onClose={() => !exportingPdf && setShareSheetOpen(false)}
          title="Share OSee Report"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Export includes the scanned photo, category styling, colored attribute boxes, and full details.
            </p>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', borderRadius: 16, minHeight: 46 }}
              disabled={exportingPdf}
              onClick={() => handleSharePdf(false)}
            >
              {exportingPdf ? <Loader2 size={16} className="spin-icon" /> : <Share2 size={16} />}
              <span>{exportingPdf ? 'Building PDF...' : 'Share as PDF (Image + Info)'}</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', borderRadius: 16, minHeight: 44 }}
              disabled={exportingPdf}
              onClick={() => handleSharePdf(true)}
            >
              <Download size={16} />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', borderRadius: 16, minHeight: 42 }}
              onClick={handleCopySummary}
            >
              <Copy size={15} />
              <span>Copy Text Summary</span>
            </button>
          </div>
        </BottomSheet>

        {/* Full-resolution Photo Lightbox Modal */}
        <Modal
          open={photoModalOpen}
          onClose={() => setPhotoModalOpen(false)}
          title={scan.title}
          footer={
            scan.imageUrl ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setPhotoModalOpen(false);
                  setCropperOpen(true);
                }}
              >
                <Crop size={15} />
                <span>Select part to scan</span>
              </button>
            ) : null
          }
        >
          {scan.imageUrl && (
            <img
              src={scan.imageUrl}
              alt={scan.title}
              style={{ width: '100%', borderRadius: 16, maxHeight: '64dvh', objectFit: 'contain' }}
            />
          )}
        </Modal>

        {/* Region Crop & Re-scan Overlay */}
        <AnimatePresence>
          {cropperOpen && scan.imageUrl && (
            <ImageRegionSelector
              imageSrc={scan.imageUrl}
              busy={reScanning}
              stageLabel={stageLabel}
              onCancel={() => !reScanning && setCropperOpen(false)}
              onConfirmCrop={async (croppedFile) => {
                setReScanning(true);
                setStageLabel('Analyzing selection...');
                try {
                  const [qrInfo, nextResult] = await Promise.all([
                    decodeQrFromImage(croppedFile).catch(() => null),
                    scanService.analyzeImage({
                      file: croppedFile,
                      mode: isFood ? 'food' : isCode ? 'ocr' : 'auto',
                      onStage: (evt) => {
                        if (evt?.message) setStageLabel(evt.message);
                      },
                    }),
                  ]);
                  const enriched = {
                    ...nextResult,
                    category: isCode || qrInfo ? 'code' : nextResult.category,
                    detectedQr: qrInfo || null,
                  };
                  upsertLocalScan(enriched);
                  setCropperOpen(false);
                  navigate(`/results/${nextResult.scanId}`, { state: { scan: enriched } });
                } catch (err) {
                  notify({
                    title: 'Region scan failed',
                    message: err.message || 'Could not analyze selection.',
                    type: 'error',
                  });
                } finally {
                  setReScanning(false);
                }
              }}
            />
          )}
        </AnimatePresence>

        {/* Live Bluish-Purple Boundary Glow While Re-scanning Selection */}
        <GeminiEdgeGlow active={reScanning && prefs.edgeGlowEnabled !== false} />
      </div>
    </div>
  );
}
