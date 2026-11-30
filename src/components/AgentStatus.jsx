import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, CircleDashed, AlertCircle, Cpu } from 'lucide-react';
import { MOTION_EASE } from '../utils/motion.js';

const STAGE_ORDER = [
  'Understanding image',
  'Identifying objects',
  'Extracting information',
  'Gathering knowledge',
  'Preparing response',
];

export function AgentStatus({ events = [], agentsUsed = [], isRunning = false }) {
  const prefersReducedMotion = useReducedMotion();

  const stageMap = new Map();
  for (const evt of events) {
    if (evt?.stage) {
      stageMap.set(evt.stage, evt);
    }
  }

  // Only show stages that have actually been emitted by backend execution events
  const activeStages = STAGE_ORDER.filter((stage) => stageMap.has(stage));
  const completedCount = activeStages.filter(
    (stage) => stageMap.get(stage)?.status === 'completed'
  ).length;
  const progressPct =
    activeStages.length > 0 ? Math.round((completedCount / STAGE_ORDER.length) * 100) : 0;

  if (!isRunning && activeStages.length === 0 && agentsUsed.length === 0) {
    return null;
  }

  return (
    <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Cpu size={16} color="var(--accent-lens)" />
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>
            {isRunning ? 'AI Orchestrator Active' : 'Agents Executed'}
          </span>
        </div>
        {isRunning && (
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            {progressPct}%
          </span>
        )}
      </div>

      {isRunning && (
        <div
          style={{
            height: 4,
            borderRadius: 999,
            background: 'var(--bg-subtle)',
            overflow: 'hidden',
          }}
        >
          <motion.div
            style={{
              height: '100%',
              background: 'var(--accent-lens)',
              borderRadius: 999,
            }}
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(8, progressPct)}%` }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: MOTION_EASE }}
          />
        </div>
      )}

      {activeStages.length > 0 && (
        <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <AnimatePresence initial={false}>
            {activeStages.map((stage) => {
              const evt = stageMap.get(stage);
              const isDone = evt.status === 'completed';
              const isFailed = evt.status === 'failed';
              return (
                <motion.li
                  key={stage}
                  initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.18, ease: MOTION_EASE }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: 13,
                    color: isDone ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {isDone ? (
                      <CheckCircle2 size={15} color="var(--accent-success)" />
                    ) : isFailed ? (
                      <AlertCircle size={15} color="var(--accent-danger)" />
                    ) : (
                      <CircleDashed size={15} color="var(--accent-lens)" />
                    )}
                    <span>{stage}</span>
                  </span>
                  {evt.agent && (
                    <span className="pill-badge" style={{ fontSize: 11, padding: '2px 8px' }}>
                      {evt.agent}
                    </span>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      {agentsUsed.length > 0 && activeStages.length === 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {agentsUsed.map((agent) => (
            <span key={agent} className="pill-badge pill-badge-lens">
              {agent}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
