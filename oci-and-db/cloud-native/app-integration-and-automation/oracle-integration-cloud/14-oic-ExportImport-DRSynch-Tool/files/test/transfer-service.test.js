import test from 'node:test';
import assert from 'node:assert/strict';
import { TransferService } from '../src/transfer-service.js';

const sourceConnection = { baseUrl: 'https://source.example.com', role: 'source' };
const targetConnection = { baseUrl: 'https://target.example.com', role: 'target' };
const flow = { type: 'integration', id: 'FLOW|01.00.0000', name: 'Flow', version: '01.00.0000' };

function harness({ existing = [], exportError, importError } = {}) {
  const calls = [];
  const clients = {
    source: {
      list: async () => [],
      exportArtifact: async artifact => { calls.push(['export', artifact.id]); if (exportError) throw exportError; return Buffer.from('archive'); }
    },
    target: {
      list: async type => existing.filter(item => item.type === type),
      importArtifact: async (artifact, bytes, overwrite) => { calls.push(['import', artifact.id, overwrite, bytes.toString()]); if (importError) throw importError; }
    }
  };
  const audit = [];
  const service = new TransferService({ clientFactory: connection => clients[connection.role], auditLog: { record: async entry => audit.push(entry) } });
  return { service, calls, audit };
}

async function completed(service, id) {
  for (let i = 0; i < 30; i++) {
    const job = service.get(id, 'session');
    if (job.status.startsWith('completed')) return job;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('job did not complete');
}

test('detects exact artifact identifier/version conflicts', async () => {
  const { service } = harness({ existing: [flow, { ...flow, id: 'OTHER|01.00.0000' }] });
  const conflicts = await service.conflicts(targetConnection, [flow]);
  assert.deepEqual(conflicts, [flow]);
});

test('transfers by exporting then importing', async () => {
  const { service, calls, audit } = harness();
  const started = service.start({ sessionId: 'session', sourceConnection, targetConnection, sourceSide: 'source', items: [flow] });
  const job = await completed(service, started.id);
  assert.equal(job.status, 'completed');
  assert.deepEqual(calls, [['export', flow.id], ['import', flow.id, false, 'archive']]);
  assert.equal(audit[0].status, 'succeeded');
});

test('honors overwrite and skip conflict decisions', async () => {
  const overwrite = harness({ existing: [flow] });
  let started = overwrite.service.start({ sessionId: 'session', sourceConnection, targetConnection, sourceSide: 'source', items: [flow], resolutions: { 'integration:flow|01.00.0000': 'overwrite' } });
  let job = await completed(overwrite.service, started.id);
  assert.equal(job.results[0].status, 'succeeded');
  assert.equal(overwrite.calls[1][2], true);

  const skip = harness({ existing: [flow] });
  started = skip.service.start({ sessionId: 'session', sourceConnection, targetConnection, sourceSide: 'source', items: [flow], resolutions: { 'integration:flow|01.00.0000': 'skip' } });
  job = await completed(skip.service, started.id);
  assert.equal(job.results[0].status, 'skipped');
  assert.deepEqual(skip.calls, []);
});

test('records export/import failures and continues to a terminal state', async () => {
  const { service, audit } = harness({ importError: new Error('remote failure') });
  const started = service.start({ sessionId: 'session', sourceConnection, targetConnection, sourceSide: 'source', items: [flow] });
  const job = await completed(service, started.id);
  assert.equal(job.status, 'completed_with_errors');
  assert.equal(job.results[0].status, 'failed');
  assert.equal(job.results[0].message, 'Unexpected transfer failure.');
  assert.equal(audit[0].status, 'failed');
});
