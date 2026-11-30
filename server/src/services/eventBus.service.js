import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';

class ExecutionEventBus extends EventEmitter {
  constructor() {
    super();
    this.jobs = new Map();
    this.maxStoredJobs = 200;
  }

  createJob({ jobId = crypto.randomUUID(), userId, scanId = null }) {
    const job = {
      jobId,
      userId,
      scanId,
      status: 'running',
      currentStage: 'Initializing',
      agents: {},
      events: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.jobs.set(jobId, job);
    this.#pruneOldJobs();
    return job;
  }

  emitStage(jobId, { stage, agent = 'orchestrator', status = 'started', message = '', meta = {} }) {
    const job = this.jobs.get(jobId);
    if (!job) return;

    const event = {
      id: crypto.randomUUID(),
      jobId,
      scanId: job.scanId,
      stage,
      agent,
      status,
      message: message || stage,
      meta,
      timestamp: new Date().toISOString(),
    };

    job.currentStage = stage;
    job.updatedAt = event.timestamp;
    if (agent) {
      job.agents[agent] = {
        status,
        stage,
        updatedAt: event.timestamp,
      };
    }
    job.events.push(event);

    this.emit(`job:${jobId}`, { type: 'stage', payload: event });
  }

  completeJob(jobId, result) {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.status = 'completed';
    job.scanId = result?.scanId || job.scanId;
    job.updatedAt = new Date().toISOString();
    this.emit(`job:${jobId}`, { type: 'result', payload: result });
  }

  failJob(jobId, error) {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.status = 'failed';
    job.error = {
      code: error?.code || 'ORCHESTRATION_FAILED',
      message: error?.message || 'Analysis failed.',
    };
    job.updatedAt = new Date().toISOString();
    this.emit(`job:${jobId}`, { type: 'error', payload: job.error });
  }

  getJob(jobId, userId) {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    if (userId && job.userId !== userId) return null;
    return job;
  }

  getRecentJobsForUser(userId, limit = 10) {
    const results = [];
    for (const job of this.jobs.values()) {
      if (job.userId === userId) {
        results.push(job);
      }
    }
    return results
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, limit);
  }

  subscribe(jobId, listener) {
    const channel = `job:${jobId}`;
    this.on(channel, listener);
    return () => this.off(channel, listener);
  }

  #pruneOldJobs() {
    if (this.jobs.size <= this.maxStoredJobs) return;
    const entries = Array.from(this.jobs.entries()).sort(
      (a, b) => new Date(a[1].updatedAt) - new Date(b[1].updatedAt)
    );
    const removeCount = this.jobs.size - this.maxStoredJobs;
    for (let i = 0; i < removeCount; i += 1) {
      this.jobs.delete(entries[i][0]);
    }
  }
}

export const eventBus = new ExecutionEventBus();
