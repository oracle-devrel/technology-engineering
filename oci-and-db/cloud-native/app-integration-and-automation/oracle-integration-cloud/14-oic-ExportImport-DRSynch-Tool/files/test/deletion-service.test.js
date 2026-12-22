import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../src/errors.js';
import { DeletionService } from '../src/deletion-service.js';

const connection = { baseUrl: 'https://instance.example.com' };
const integration = { type: 'integration', id: 'FLOW|01.00.0000', name: 'Flow' };
const project = { type: 'project', id: 'PROJECT', name: 'Project' };

async function completed(service, id) {
  for (let i = 0; i < 30; i++) {
    const job = service.get(id, 'session');
    if (job.status.startsWith('completed')) return job;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('deletion job did not complete');
}

test('deletes selected integrations and projects and records audit events', async () => {
  const calls = [];
  const audit = [];
  const service = new DeletionService({
    clientFactory: () => ({ deleteArtifact: async artifact => calls.push(artifact) }),
    auditLog: { record: async entry => audit.push(entry) }
  });
  const started = service.start({ sessionId: 'session', actorId: 'actor', connection, side: 'source', items: [integration, project] });
  const job = await completed(service, started.id);
  assert.equal(job.status, 'completed');
  assert.deepEqual(calls.map(item => [item.type, item.id]), [['integration', integration.id], ['project', project.id]]);
  assert.deepEqual(audit.map(entry => [entry.action, entry.artifactType, entry.status]), [
    ['delete', 'integration', 'succeeded'], ['delete', 'project', 'succeeded']
  ]);
});

test('reports OIC deletion failures without aborting remaining artifacts', async () => {
  const service = new DeletionService({
    clientFactory: () => ({
      deleteArtifact: async artifact => {
        if (artifact.type === 'integration') throw new AppError('OIC rejected deletion of an active artifact.', { code: 'OIC_API_ERROR', status: 502 });
      }
    }),
    auditLog: { record: async () => {} }
  });
  const started = service.start({ sessionId: 'session', actorId: 'actor', connection, side: 'target', items: [integration, project] });
  const job = await completed(service, started.id);
  assert.equal(job.status, 'completed_with_errors');
  assert.equal(job.results[0].status, 'failed');
  assert.match(job.results[0].message, /active artifact/);
  assert.equal(job.results[1].status, 'succeeded');
  assert.throws(() => service.get(job.id, 'another-session'), /not found/);
});
