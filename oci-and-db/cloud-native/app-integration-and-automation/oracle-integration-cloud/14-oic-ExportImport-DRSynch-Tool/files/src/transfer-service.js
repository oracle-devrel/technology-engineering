import crypto from 'node:crypto';
import { AppError } from './errors.js';
import { validateArtifacts } from './validation.js';

const artifactKey = artifact => `${artifact.type}:${artifact.id}`.toLowerCase();

export class TransferService {
  constructor({ clientFactory, auditLog }) {
    this.clientFactory = clientFactory;
    this.auditLog = auditLog;
    this.jobs = new Map();
  }

  async conflicts(targetConnection, items) {
    const artifacts = validateArtifacts(items);
    const client = this.clientFactory(targetConnection);
    const wantedTypes = new Set(artifacts.map(item => item.type));
    const existing = (await Promise.all([...wantedTypes].map(type => client.list(type)))).flat();
    const keys = new Set(existing.map(artifactKey));
    return artifacts.filter(item => keys.has(artifactKey(item)));
  }

  start({ sessionId, actorId, sourceConnection, targetConnection, sourceSide, items, resolutions = {} }) {
    const artifacts = validateArtifacts(items);
    for (const item of artifacts) {
      const choice = resolutions[artifactKey(item)];
      if (choice && !['overwrite', 'skip'].includes(choice)) throw new AppError('Invalid conflict resolution.', { code: 'VALIDATION_ERROR', status: 400 });
    }
    const job = {
      id: crypto.randomUUID(), sessionId, actorId, sourceSide, status: 'queued', createdAt: new Date().toISOString(),
      total: artifacts.length, completed: 0, current: null, results: []
    };
    this.jobs.set(job.id, job);
    queueMicrotask(() => this.run(job, sourceConnection, targetConnection, artifacts, resolutions));
    return this.publicJob(job);
  }

  async run(job, sourceConnection, targetConnection, artifacts, resolutions) {
    job.status = 'running';
    const source = this.clientFactory(sourceConnection);
    const target = this.clientFactory(targetConnection);
    for (const artifact of artifacts) {
      job.current = { id: artifact.id, name: artifact.name, phase: 'checking' };
      let result;
      try {
        const conflicts = await this.conflicts(targetConnection, [artifact]);
        const resolution = resolutions[artifactKey(artifact)];
        if (conflicts.length && !resolution) throw new AppError('A target conflict requires a resolution.', { code: 'CONFLICT', status: 409 });
        if (conflicts.length && resolution === 'skip') {
          result = { artifact, status: 'skipped', message: 'Skipped by conflict policy.' };
        } else {
          job.current.phase = 'exporting';
          const archive = await source.exportArtifact(artifact);
          job.current.phase = 'importing';
          await target.importArtifact(artifact, archive, resolution === 'overwrite');
          result = { artifact, status: 'succeeded', message: 'Exported and imported successfully.' };
        }
      } catch (error) {
        result = { artifact, status: 'failed', message: error instanceof AppError ? error.message : 'Unexpected transfer failure.', code: error.code || 'TRANSFER_FAILED' };
      }
      job.results.push(result);
      job.completed += 1;
      await this.auditLog.record({
        actorId: job.actorId,
        action: 'transfer', artifactType: artifact.type, artifactId: artifact.id,
        direction: `${job.sourceSide}->${job.sourceSide === 'source' ? 'target' : 'source'}`,
        status: result.status, message: result.message,
        sourceHost: new URL(sourceConnection.baseUrl).hostname,
        targetHost: new URL(targetConnection.baseUrl).hostname
      });
    }
    job.current = null;
    job.finishedAt = new Date().toISOString();
    job.status = job.results.some(item => item.status === 'failed') ? 'completed_with_errors' : 'completed';
  }

  get(id, sessionId) {
    const job = this.jobs.get(id);
    if (!job || job.sessionId !== sessionId) throw new AppError('Transfer job was not found.', { code: 'NOT_FOUND', status: 404 });
    return this.publicJob(job);
  }

  publicJob(job) {
    return { id: job.id, status: job.status, createdAt: job.createdAt, finishedAt: job.finishedAt, total: job.total, completed: job.completed, current: job.current, results: job.results };
  }
}
