import test from 'node:test';
import assert from 'node:assert/strict';
import { SyncService } from '../src/sync-service.js';

const flow = { type: 'integration', id: 'FLOW|01', name: 'Flow', status: 'CONFIGURED', updatedAt: '2026-01-01' };
const project = { type: 'project', id: 'PROJECT', name: 'Project' };
function harness({ source = [flow], target = [], members = {}, importError, auditError } = {}) {
  const calls = [], audit = [];
  const sourceConnection = { baseUrl: 'https://primary.example.com', role: 'source' };
  const targetConnection = { baseUrl: 'https://dr.example.com', role: 'target' };
  const inventories = { source, target };
  const service = new SyncService({
    clientFactory: connection => ({
      list: async type => structuredClone(inventories[connection.role].filter(item => item.type === type)),
      listProjectIntegrations: async id => structuredClone(members[`${connection.role}:${id}`] || []),
      exportArtifact: async item => { calls.push(['export', connection.role, item.id]); return Buffer.from('archive'); },
      importArtifact: async (item, archive, overwrite) => {
        calls.push(['import', connection.role, item.id, overwrite]);
        if (importError) throw importError;
      }
    }),
    auditLog: { record: async entry => { if (auditError) throw auditError; audit.push(entry); } }
  });
  const options = { sessionId: 's', actorId: 'a', sourceConnection, targetConnection };
  return { service, options, calls, audit, inventories };
}
async function finish(h, plan) {
  const job = h.service.start({ ...h.options, planId: plan.id });
  for (let i = 0; i < 100; i++) {
    const current = h.service.get(job.id, 's');
    if (current.status.startsWith('completed')) return current;
    await new Promise(resolve => setTimeout(resolve, 1));
  }
  throw new Error('Job did not finish');
}

test('sync preview is read-only and classifies creates, replacements and DR-only retention', async () => {
  const h = harness({ source: [flow, project], target: [flow, { ...flow, id: 'DR_ONLY' }] });
  const plan = await h.service.preview(h.options);
  assert.deepEqual(plan.rows.map(row => row.action), ['create', 'replace', 'retain']);
  assert.equal(h.calls.length, 0);
  const job = await finish(h, plan);
  assert.equal(job.status, 'completed');
  assert.deepEqual(h.calls, [['export', 'source', 'PROJECT'], ['import', 'target', 'PROJECT', false], ['export', 'source', flow.id], ['import', 'target', flow.id, true]]);
  assert.equal(h.audit[0].action, 'synchronize');
  assert.equal(job.results[2].status, 'skipped');
});

test('project members are synchronized only through the project archive', async () => {
  const h = harness({ source: [project, flow], members: { 'source:PROJECT': [flow] } });
  const plan = await h.service.preview(h.options);
  assert.equal(plan.rows.length, 1);
  assert.equal((await finish(h, plan)).status, 'completed');
  assert.equal(h.calls.length, 2);
});

test('active DR integrations and active project members are blocked', async () => {
  const h = harness({ source: [flow, project], target: [{ ...flow, status: 'ACTIVATED' }, project], members: { 'target:PROJECT': [{ ...flow, id: 'MEMBER', status: 'ACTIVATED' }] } });
  const plan = await h.service.preview(h.options);
  assert.ok(plan.rows.every(row => row.action === 'blocked'));
  assert.throws(() => h.service.start({ ...h.options, planId: plan.id }), /No artifacts/);
  assert.equal(h.calls.length, 0);
});

test('stale preview stops before exporting or importing', async () => {
  const h = harness();
  const plan = await h.service.preview(h.options);
  h.inventories.source.push(project);
  const job = await finish(h, plan);
  assert.equal(job.status, 'completed_with_errors');
  assert.match(job.error, /Inventory changed/);
  assert.equal(h.calls.length, 0);
});

test('sync rejects same instance, invalid scope, other sessions, expired plans and reconnected instances', async () => {
  const h = harness();
  await assert.rejects(h.service.preview({ ...h.options, targetConnection: h.options.sourceConnection }), /different instances/);
  await assert.rejects(h.service.preview({ ...h.options, scope: 'connection' }), /Invalid/);
  let plan = await h.service.preview(h.options);
  assert.throws(() => h.service.start({ ...h.options, planId: plan.id, sessionId: 'other' }), /not found/);
  assert.throws(() => h.service.start({ ...h.options, planId: plan.id, targetConnection: { ...h.options.targetConnection } }), /Connections changed/);
  h.service.plans.get(plan.id).expiresAt = 0;
  assert.throws(() => h.service.start({ ...h.options, planId: plan.id }), /expired/);
  plan = await h.service.preview(h.options);
  const job = await finish(h, plan);
  assert.throws(() => h.service.get(job.id, 'other'), /not found/);
  assert.throws(() => h.service.start({ ...h.options, planId: plan.id }), /not found/);
  assert.equal('sessionId' in job, false);
});

test('sync handles more than the manual transfer limit of 100 artifacts', async () => {
  const h = harness({ source: Array.from({ length: 101 }, (_, i) => ({ ...flow, id: `FLOW${i}` })) });
  const job = await finish(h, await h.service.preview(h.options));
  assert.equal(job.completed, 101);
  assert.equal(job.status, 'completed');
});

test('import failures continue, audit failures terminate and both release the lock', async () => {
  for (const failure of [{ importError: new Error('sensitive') }, { auditError: new Error('sensitive') }]) {
    const h = harness({ source: [flow, project], ...failure });
    const job = await finish(h, await h.service.preview(h.options));
    assert.equal(job.status, 'completed_with_errors');
    assert.equal(h.service.locks.size, 0);
    assert.ok(!JSON.stringify(job).includes('sensitive'));
    if (failure.importError) assert.equal(job.completed, 2);
  }
});

test('prevents overlapping sync jobs to the same destination', async () => {
  const h = harness();
  const first = await h.service.preview(h.options);
  const second = await h.service.preview({ ...h.options, sessionId: 'other' });
  h.service.start({ ...h.options, planId: first.id });
  assert.throws(() => h.service.start({ ...h.options, sessionId: 'other', planId: second.id }), /already running/);
});

test('changed DR metadata during export prevents replacement', async () => {
  const h = harness({ target: [flow] });
  const originalFactory = h.service.clientFactory;
  h.service.clientFactory = connection => {
    const client = originalFactory(connection);
    if (connection.role === 'source') client.exportArtifact = async () => {
      h.inventories.target = [{ ...flow, updatedAt: '2026-02-01' }];
      return Buffer.from('archive');
    };
    return client;
  };
  const job = await finish(h, await h.service.preview(h.options));
  assert.equal(job.status, 'completed_with_errors');
  assert.match(job.results[0].message, /changed during synchronization/);
  assert.equal(h.calls.length, 0);
});

test('canonical aliases of the primary instance cannot be used as DR', async () => {
  const h = harness();
  const originalFactory = h.service.clientFactory;
  h.service.clientFactory = connection => {
    const client = originalFactory(connection);
    const list = client.list;
    client.list = async type => {
      connection.resolvedBaseUrl = 'https://design.example.com';
      connection.resolvedInstanceName = 'same-instance';
      return list(type);
    };
    return client;
  };
  await assert.rejects(h.service.preview(h.options), /resolve to the same/);
});
