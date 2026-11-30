import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ExternalLink,
  FileText,
  Info,
  MessageSquare,
  Share2,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AgentStatus } from '../components/AgentStatus.jsx';
import { AnalysisCard } from '../components/AnalysisCard.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ImagePreview } from '../components/ImagePreview.jsx';
import { SkeletonLoader } from '../components/SkeletonLoader.jsx';
import { useAuth } from '../context/authContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { libraryService } from '../services/libraryService.js';
import { SAMPLE_LIBRARY_PREVIEWS } from '../services/mockData.js';
import { scanService } from '../services/scanService.js';
import { pageVariants } from '../utils/motion.js';

export default function ResultsPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { isAuthenticated } = useAuth();
  const { notify } = useNotifications();

  const sampleMatch = id ? SAMPLE_LIBRARY_PREVIEWS.find((item) => item.id === id) : null;
  const initialScan = location.state?.scan || sampleMatch || null;
  const needsRemoteFetch = Boolean(id && !initialScan && isAuthenticated);

  const [fetchedScan, setFetchedScan] = useState(null);
  const [loading, setLoading] = useState(needsRemoteFetch);
  const [fetchError, setFetchError] = useState(null);
  const [isSaved, setIsSaved] = useState(false);

  const scan = initialScan || fetchedScan;
  const error =
    !initialScan && id && !isAuthenticated
      ? 'Sign in to view saved scan analysis details.'
      : fetchError;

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

  const handleSave = async () => {
    if (!scan || scan.isSample || !isAuthenticated) return;
    try {
      await libraryService.saveScan({ scanId: scan.scanId || scan.id });
      setIsSaved(true);
      notify({ title: 'Saved to library', type: 'success' });
    } catch (err) {
      notify({ title: 'Save failed', message: err.message, type: 'error' });
    }
  };

  const handleShare = async () => {
    if (!scan) return;
    const shareText = `${scan.title}\n\n${scan.summary}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: scan.title, text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
        notify({ title: 'Summary copied to clipboard', type: 'success' });
      }
    } catch {
      // User dismissed share sheet
    }
  };

  if (loading) {
    return (
      <div className="page-stack">
        <SkeletonLoader variant="text" count={4} />
        <SkeletonLoader variant="card" count={2} />
      </div>
    );
  }

  if (error || !scan) {
    return (
      <div className="page-stack">
        <EmptyState
          icon={Info}
          title="Analysis not available"
          description={error || 'Select a scan from your library or capture a new image.'}
          action={
            <button type="button" className="btn btn-primary" onClick={() => navigate('/scan')}>
              Open Scanner
            </button>
          }
        />
      </div>
    );
  }

  const details = Array.isArray(scan.details) ? scan.details : [];
  const visualDetails = details.filter((d) => !d.kind || d.kind === 'visual' || d.kind === 'system');
  const ocrDetails = details.filter((d) => d.kind === 'ocr');
  const nutritionDetails = details.filter((d) => d.kind === 'nutrition');
  const knowledgeDetails = details.filter((d) => d.kind === 'knowledge' || d.kind === 'research');
  const extractedTextItem = ocrDetails.find((d) => d.label === 'Extracted Text');

  return (
    <motion.div
      className="page-stack"
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>

        <div style={{ display: 'flex', gap: 8 }}>
          {!scan.isSample && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleSave}
              disabled={isSaved}
            >
              <Bookmark size={15} fill={isSaved ? 'currentColor' : 'none'} />
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={handleShare}>
            <Share2 size={15} />
            <span>Share</span>
          </button>
        </div>
      </div>

      {scan.imageUrl && <ImagePreview src={scan.imageUrl} alt={scan.title} aspectRatio="16 / 10" />}

      {/* Main Summary Card */}
      <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span className="pill-badge pill-badge-lens" style={{ textTransform: 'capitalize' }}>
            {scan.category || 'general'}
          </span>
          {typeof scan.confidence === 'number' && (
            <span className="pill-badge">
              Confidence {Math.round(scan.confidence * 100)}%
            </span>
          )}
          {scan.isSample && (
            <span className="pill-badge pill-badge-warning">Sample Preview (Not Live AI)</span>
          )}
        </div>

        <h1 className="page-title">{scan.title}</h1>
        <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {scan.summary}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate(`/chat?scanId=${encodeURIComponent(scan.scanId || scan.id)}`)}
          >
            <MessageSquare size={16} />
            <span>Ask AI Follow-up</span>
          </button>
        </div>
      </section>

      {/* Structured Detail Cards */}
      <div className="grid-2">
        {visualDetails.length > 0 && (
          <AnalysisCard title="Visual Observations" icon={Sparkles} items={visualDetails} />
        )}

        {ocrDetails.length > 0 && (
          <AnalysisCard
            title="Extracted Text & Fields"
            icon={FileText}
            items={ocrDetails}
            copyableText={extractedTextItem?.value || null}
          />
        )}

        {nutritionDetails.length > 0 && (
          <AnalysisCard
            title="Nutrition & Ingredients"
            icon={Utensils}
            items={nutritionDetails}
            badge={<span className="pill-badge pill-badge-warning">Approx. Estimates</span>}
          />
        )}

        {knowledgeDetails.length > 0 && (
          <AnalysisCard title="Context & Knowledge" icon={BookOpen} items={knowledgeDetails} />
        )}
      </div>

      {/* Sources & Grounding */}
      {Array.isArray(scan.sources) && scan.sources.length > 0 && (
        <section className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>References & Source Distinction</h3>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {scan.sources.map((src, index) => (
              <li
                key={`${src.title}-${index}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: 13.5,
                }}
              >
                <span>{src.title}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <span
                    className={`pill-badge ${
                      src.origin === 'retrieved' ? 'pill-badge-success' : ''
                    }`}
                  >
                    {src.origin === 'retrieved' ? 'Retrieved source' : 'Model context'}
                  </span>
                  {src.url && (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${src.title}`}
                      style={{ color: 'var(--accent-lens)' }}
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Agents Executed */}
      <AgentStatus agentsUsed={scan.agentsUsed || []} />

      {/* Suggested Follow-up Questions */}
      {Array.isArray(scan.suggestedQuestions) && scan.suggestedQuestions.length > 0 && (
        <section className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Suggested Follow-up Questions</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {scan.suggestedQuestions.map((question) => (
              <button
                key={question}
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 38, padding: '6px 14px', fontSize: 13, textAlign: 'left', whiteSpace: 'normal', height: 'auto' }}
                onClick={() =>
                  navigate(
                    `/chat?scanId=${encodeURIComponent(scan.scanId || scan.id)}&q=${encodeURIComponent(
                      question
                    )}`
                  )
                }
              >
                {question}
              </button>
            ))}
          </div>
        </section>
      )}
    </motion.div>
  );
}
