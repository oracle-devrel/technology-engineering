import crypto from 'node:crypto';
import { AppError } from './errors.js';
import { validateArtifacts } from './validation.js';

export class DeletionService {
  constructor({ clientFactory, auditLog }) {
    this.clientFactory = clientFactory;
    this.auditLog = auditLog;
    this.jobs = new Map();
  }

  start({ sessionId, actorId, connection, side, items }) {
    const artifacts = validateArtifacts(items);
    const job = {
      id: crypto.randomUUID(), sessionId, actorId, side, status: 'queued', createdAt: new Date().toISOString(),
      total: artifacts.length, completed: 0, current: null, results: []
    };
    this.jobs.set(job.id, job);
    queueMicrotask(() => this.run(job, connection, artifacts));
    return this.publicJob(job);
  }

  async run(job, connection, artifacts) {
    job.status = 'running';
    const client = this.clientFactory(connection);
    for (const artifact of artifacts) {
      job.current = { id: artifact.id, name: artifact.name, phase: 'deleting' };
      let result;
      try {
        await client.deleteArtifact(artifact);
        result = { artifact, status: 'succeeded', message: 'Deleted successfully.' };
      } catch (error) {
        result = {
          artifact, status: 'failed', code: error.code || 'DELETE_FAILED',
          message: error instanceof AppError ? error.message : 'Unexpected deletion failure.'
        };
      }
      job.results.push(result);
      job.completed += 1;
      await this.auditLog.record({
        actorId: job.actorId, action: 'delete', side: job.side,
        artifactType: artifact.type, artifactId: artifact.id,
        status: result.status, message: result.message,
        host: new URL(connection.baseUrl).hostname
      });
    }
    job.current = null;
    job.finishedAt = new Date().toISOString();
    job.status = job.results.some(result => result.status === 'failed') ? 'completed_with_errors' : 'completed';
  }

  get(id, sessionId) {
    const job = this.jobs.get(id);
    if (!job || job.sessionId !== sessionId) throw new AppError('Deletion job was not found.', { code: 'NOT_FOUND', status: 404 });
    return this.publicJob(job);
  }

  publicJob(job) {
    return { id: job.id, status: job.status, createdAt: job.createdAt, finishedAt: job.finishedAt, total: job.total, completed: job.completed, current: job.current, results: job.results };
  }
}
