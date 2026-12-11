import crypto from 'node:crypto';
import { AppError } from './errors.js';

const key = item => `${item.type}:${item.id}`.toLowerCase();
const identity = c => `${new URL(c.resolvedBaseUrl || c.baseUrl).origin}/${(c.resolvedInstanceName || c.instanceName || '').toLowerCase()}`;
const active = item => /^(ACTIVATED|ACTIVE|ACTIVATING|DEACTIVATING)$/i.test(item.status || '');
const fingerprint = items => JSON.stringify([...items].sort((a, b) => key(a).localeCompare(key(b))));
const fail = (message, code = 'SYNC_CONFLICT', status = 409) => new AppError(message, { code, status });

export class SyncService {
  constructor({ clientFactory, auditLog }) {
    this.clientFactory = clientFactory;
    this.auditLog = auditLog;
    this.plans = new Map();
    this.jobs = new Map();
    this.locks = new Set();
  }

  async inventory(connection, scope) {
    const client = this.clientFactory(connection);
    const types = scope === 'all' ? ['project', 'integration'] : [scope];
    const items = structuredClone((await Promise.all(types.map(type => client.list(type)))).flat());
    const members = new Set();
    for (const project of items.filter(item => item.type === 'project')) {
      project.members = await client.listProjectIntegrations(project.id);
      project.members.sort((a, b) => key(a).localeCompare(key(b)));
      project.members.forEach(item => members.add(key(item)));
    }
    return items.filter(item => item.type !== 'integration' || !members.has(key(item)));
  }

  async preview({ sessionId, sourceConnection, targetConnection, scope = 'all' }) {
    if (!['all', 'integration', 'project'].includes(scope)) throw fail('Invalid synchronization scope.', 'VALIDATION_ERROR', 400);
    if (identity(sourceConnection) === identity(targetConnection)) throw fail('Primary and DR must be different instances.');
    const [source, target] = await Promise.all([this.inventory(sourceConnection, scope), this.inventory(targetConnection, scope)]);
    // Validation/listing may resolve regional aliases to the same canonical instance.
    if (identity(sourceConnection) === identity(targetConnection)) throw fail('Primary and DR resolve to the same instance.');
    const destination = new Map(target.map(item => [key(item), item]));
    const sourceKeys = new Set(source.map(key));
    const rows = source.map(artifact => {
      const existing = destination.get(key(artifact));
      const blocked = existing && (active(existing) || existing.members?.some(active));
      return {
        artifact, action: blocked ? 'blocked' : existing ? 'replace' : 'create',
        message: blocked ? 'DR artifact has active integrations. Deactivate them and preview again.'
          : existing ? artifact.type === 'project'
            ? 'Replace entire DR project (including DR-only contents); backup and restore attempted on import failure.'
            : 'Refresh this identifier and version from primary.' : 'Import from primary.'
      };
    });
    for (const artifact of target.filter(item => !sourceKeys.has(key(item)))) {
      rows.push({ artifact, action: 'retain', message: 'DR-only artifact; retained.' });
    }
    const now = Date.now();
    for (const [id, plan] of this.plans) if (plan.expiresAt <= now) this.plans.delete(id);
    // A new preview supersedes any unused preview from this session.
    for (const [id, plan] of this.plans) if (plan.sessionId === sessionId) this.plans.delete(id);
    const plan = {
      id: crypto.randomUUID(), sessionId, scope, sourceConnection, targetConnection,
      sourceIdentity: identity(sourceConnection), targetIdentity: identity(targetConnection),
      sourceFingerprint: fingerprint(source), targetFingerprint: fingerprint(target),
      expiresAt: now + 10 * 60_000, rows
    };
    this.plans.set(plan.id, plan);
    return { id: plan.id, scope, expiresAt: new Date(plan.expiresAt).toISOString(), rows,
      primary: { label: sourceConnection.label, baseUrl: sourceConnection.baseUrl, instanceName: sourceConnection.resolvedInstanceName || sourceConnection.instanceName },
      dr: { label: targetConnection.label, baseUrl: targetConnection.baseUrl, instanceName: targetConnection.resolvedInstanceName || targetConnection.instanceName } };
  }

  reviewedPlan({ sessionId, planId, sourceConnection, targetConnection }) {
    const plan = this.plans.get(planId);
    if (!plan || plan.sessionId !== sessionId) throw fail('Synchronization preview was not found. Preview again.', 'NOT_FOUND', 404);
    if (plan.expiresAt <= Date.now()) throw fail('Synchronization preview expired. Preview again.');
    if (plan.sourceConnection !== sourceConnection || plan.targetConnection !== targetConnection ||
      plan.sourceIdentity !== identity(sourceConnection) || plan.targetIdentity !== identity(targetConnection)) {
      throw fail('Connections changed. Preview again.');
    }
    return plan;
  }

  start(options) {
    const { sessionId, actorId, planId } = options;
    const plan = this.reviewedPlan(options);
    if (this.locks.has(plan.targetIdentity)) throw fail('A synchronization to this DR instance is already running.');
    if (!plan.rows.some(row => ['create', 'replace'].includes(row.action))) throw fail('No artifacts are eligible for synchronization.');
    const job = { id: crypto.randomUUID(), sessionId, actorId, status: 'queued', createdAt: new Date().toISOString(),
      total: plan.rows.length, completed: 0, current: null, results: [] };
    this.plans.delete(planId);
    this.jobs.set(job.id, job);
    this.locks.add(plan.targetIdentity);
    queueMicrotask(() => this.run(job, plan));
    return this.publicJob(job);
  }

  async run(job, plan) {
    job.status = 'running';
    try {
      job.current = { name: 'preview inventory', phase: 'validating' };
      const [source, target] = await Promise.all([
        this.inventory(plan.sourceConnection, plan.scope), this.inventory(plan.targetConnection, plan.scope)
      ]);
      if (fingerprint(source) !== plan.sourceFingerprint || fingerprint(target) !== plan.targetFingerprint ||
        identity(plan.sourceConnection) !== plan.sourceIdentity || identity(plan.targetConnection) !== plan.targetIdentity) {
        throw fail('Inventory changed since preview. No artifacts were imported; preview again.');
      }
      const sourceClient = this.clientFactory(plan.sourceConnection);
      const targetClient = this.clientFactory(plan.targetConnection);
      for (const row of plan.rows) {
        const { artifact, action } = row;
        let result;
        try {
          if (action === 'retain' || action === 'blocked') {
            result = { artifact, action, status: action === 'blocked' ? 'failed' : 'skipped', message: row.message };
          } else {
            job.current = { name: artifact.name, phase: 'exporting' };
            const archive = await sourceClient.exportArtifact(artifact);
            job.current.phase = 'checking';
            const latest = structuredClone((await targetClient.list(artifact.type)).find(item => key(item) === key(artifact)));
            if ((action === 'create' && latest) || (action === 'replace' && !latest)) throw fail('DR inventory changed during synchronization. Preview again.');
            if (latest && (active(latest) || (artifact.type === 'project' && (await targetClient.listProjectIntegrations(artifact.id)).some(active)))) {
              throw fail('DR integrations became active. Artifact was not replaced.');
            }
            if (latest) {
              if (artifact.type === 'project') {
                latest.members = await targetClient.listProjectIntegrations(artifact.id);
                latest.members.sort((a, b) => key(a).localeCompare(key(b)));
              }
              const expected = target.find(item => key(item) === key(artifact));
              if (fingerprint([latest]) !== fingerprint([expected])) throw fail('DR artifact changed during synchronization. Preview again.');
            }
            job.current.phase = 'importing';
            await targetClient.importArtifact(artifact, archive, action === 'replace');
            result = { artifact, action, status: 'succeeded', message: 'Synchronized from primary. Validate DR connections before activation.' };
          }
        } catch (error) {
          result = { artifact, action, status: 'failed', message: error instanceof AppError ? error.message : 'Unexpected synchronization failure.', code: error.code || 'SYNC_FAILED' };
        }
        job.results.push(result);
        job.completed++;
        await this.auditLog.record({ actorId: job.actorId, action: 'synchronize', artifactType: artifact.type, artifactId: artifact.id,
          direction: 'primary->DR', status: result.status, message: result.message,
          sourceHost: new URL(plan.sourceConnection.baseUrl).hostname, targetHost: new URL(plan.targetConnection.baseUrl).hostname });
      }
      job.status = job.results.some(result => result.status === 'failed') ? 'completed_with_errors' : 'completed';
    } catch (error) {
      job.status = 'completed_with_errors';
      job.error = error instanceof AppError ? error.message : 'Synchronization stopped unexpectedly. Check the results and preview again.';
    } finally {
      job.current = null;
      job.finishedAt = new Date().toISOString();
      this.locks.delete(plan.targetIdentity);
      // Bound completed job retention without discarding active work.
      for (const [id, old] of this.jobs) if (old.finishedAt && Date.parse(old.finishedAt) < Date.now() - 86_400_000) this.jobs.delete(id);
    }
  }

  publicJob({ sessionId, actorId, ...job }) { return structuredClone(job); }

  get(id, sessionId) {
    const job = this.jobs.get(id);
    if (!job || job.sessionId !== sessionId) throw fail('Synchronization job was not found.', 'NOT_FOUND', 404);
    return this.publicJob(job);
  }
}
