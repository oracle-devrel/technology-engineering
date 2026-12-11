import { Readable } from 'node:stream';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { SyncService } from '../src/sync-service.js';

function createHarness({ clientFactory, auditEntries = [], syncScheduler } = {}) {
  const loggerEntries = [];
  const session = {
    id: 'session-id',
    auditId: 'audit-id',
    connections: new Map([
      ['source', { baseUrl: 'https://source.example.com', role: 'source' }],
      ['target', { baseUrl: 'https://target.example.com', role: 'target' }]
    ])
  };
  const app = createApp({
    config: { production: false, sessionTtlMs: 60_000 },
    sessions: {
      get: () => session,
      create: () => session,
      requireConnection(current, side) {
        const connection = current.connections.get(side);
        if (!connection) throw new Error(`missing connection for ${side}`);
        return connection;
      }
    },
    clientFactory,
    syncScheduler,
    syncService: new SyncService({ clientFactory, auditLog: { record: async entry => auditEntries.push(entry) } }),
    transferService: { conflicts: async () => [], start: () => ({}), get: () => ({}) },
    deletionService: { start: () => ({}), get: () => ({}) },
    auditLog: {
      list: () => auditEntries,
      record: async entry => { auditEntries.push(entry); return entry; }
    },
    logger: {
      request: async entry => { loggerEntries.push({ tag: 'REQUEST', ...entry }); },
      response: async entry => { loggerEntries.push({ tag: 'RESPONSE', ...entry }); },
      error: async entry => { loggerEntries.push({ tag: 'ERROR', ...entry }); }
    },
    appMeta: {
      name: 'oic-transfer-console',
      version: '9.9.9',
      description: 'Test footer description',
      node: '>=18.17',
      year: '2026'
    }
  });
  return { app, auditEntries, loggerEntries };
}

async function invoke(app, { method = 'GET', url = '/', headers = {}, body = '' } = {}) {
  const req = Readable.from(body ? [Buffer.from(body)] : []);
  Object.assign(req, { method, url, headers });
  return new Promise((resolve, reject) => {
    const chunks = [];
    const res = {
      headers: {},
      headersSent: false,
      statusCode: 200,
      setHeader(name, value) { this.headers[name] = value; },
      writeHead(statusCode, headers) {
        this.statusCode = statusCode;
        this.headers = { ...this.headers, ...headers };
        this.headersSent = true;
      },
      end(chunk = '') {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        resolve({ statusCode: this.statusCode, headers: this.headers, body: Buffer.concat(chunks).toString('utf8') });
      }
    };
    Promise.resolve(app(req, res)).catch(reject);
  });
}

test('index injects footer metadata placeholders', async () => {
  const { app } = createHarness({ clientFactory: () => ({}) });
  const response = await invoke(app);
  assert.match(response.body, /Package oic-transfer-console/);
  assert.match(response.body, /Version 9\.9\.9/);
  assert.match(response.body, /Test footer description/);
  assert.match(response.body, /Node >=18\.17/);
});

test('project integrations route returns project contents for a side', async () => {
  const seen = [];
  const { app } = createHarness({
    clientFactory: connection => ({
      async listProjectIntegrations(projectId) {
        seen.push([connection.role, projectId]);
        return [{ type: 'integration', id: 'FLOW|01.00.0000', name: 'Flow', status: 'CONFIGURED' }];
      }
    })
  });
  const response = await invoke(app, { url: '/api/projects/PROJECT_A/integrations?side=source', headers: { host: 'localhost' } });
  const payload = JSON.parse(response.body);
  assert.deepEqual(seen, [['source', 'PROJECT_A']]);
  assert.equal(payload.items[0].id, 'FLOW|01.00.0000');
});

test('project connections route returns project connections for a side', async () => {
  const seen = [];
  const { app } = createHarness({
    clientFactory: connection => ({
      async listProjectConnections(projectId) {
        seen.push([connection.role, projectId]);
        return [{ type: 'connection', id: 'REST_SAMPLE', name: 'REST Sample', status: 'CONFIGURED' }];
      }
    })
  });
  const response = await invoke(app, { url: '/api/projects/PROJECT_A/connections?side=target', headers: { host: 'localhost' } });
  const payload = JSON.parse(response.body);
  assert.deepEqual(seen, [['target', 'PROJECT_A']]);
  assert.equal(payload.items[0].id, 'REST_SAMPLE');
});

test('activation route changes integration state and records an audit entry', async () => {
  const seen = [];
  const auditEntries = [];
  const { app } = createHarness({
    auditEntries,
    clientFactory: connection => ({
      async setIntegrationActivation(integration, action) {
        seen.push([connection.role, integration, action]);
        return { id: integration.id, status: action === 'activate' ? 'ACTIVATED' : 'CONFIGURED' };
      }
    })
  });
  const response = await invoke(app, {
    url: '/api/integrations/FLOW%7C01.00.0000/activation',
    method: 'POST',
    headers: { host: 'localhost', 'content-type': 'application/json' },
    body: JSON.stringify({ side: 'target', action: 'activate', integration: { id: 'FLOW|01.00.0000', code: 'FLOW', version: '01.00.0000', name: 'Flow' } })
  });
  const payload = JSON.parse(response.body);
  assert.deepEqual(seen, [[
    'target',
    { id: 'FLOW|01.00.0000', code: 'FLOW', version: '01.00.0000', name: 'Flow' },
    'activate'
  ]]);
  assert.equal(payload.status, 'ACTIVATED');
  assert.equal(auditEntries[0].action, 'activation');
  assert.equal(auditEntries[0].artifactId, 'FLOW|01.00.0000');
});

test('connection state route tests the connection and records an audit entry', async () => {
  const seen = [];
  const auditEntries = [];
  const { app } = createHarness({
    auditEntries,
    clientFactory: connection => ({
      async testConnection(connectionId) {
        seen.push([connection.role, connectionId]);
        return { id: connectionId, status: 'CONFIGURED' };
      }
    })
  });
  const response = await invoke(app, {
    url: '/api/connections/REST_SAMPLE/state',
    method: 'POST',
    headers: { host: 'localhost', 'content-type': 'application/json' },
    body: JSON.stringify({ side: 'source' })
  });
  const payload = JSON.parse(response.body);
  assert.deepEqual(seen, [['source', 'REST_SAMPLE']]);
  assert.equal(payload.status, 'CONFIGURED');
  assert.equal(auditEntries[0].action, 'connection_state_check');
  assert.equal(auditEntries[0].artifactId, 'REST_SAMPLE');
});

test('project connection state route tests the project connection and records an audit entry', async () => {
  const seen = [];
  const auditEntries = [];
  const { app } = createHarness({
    auditEntries,
    clientFactory: connection => ({
      async testProjectConnection(projectId, connectionId) {
        seen.push([connection.role, projectId, connectionId]);
        return { id: connectionId, status: 'CONFIGURED' };
      }
    })
  });
  const response = await invoke(app, {
    url: '/api/projects/PROJECT_A/connections/REST_SAMPLE/state',
    method: 'POST',
    headers: { host: 'localhost', 'content-type': 'application/json' },
    body: JSON.stringify({ side: 'target' })
  });
  const payload = JSON.parse(response.body);
  assert.deepEqual(seen, [['target', 'PROJECT_A', 'REST_SAMPLE']]);
  assert.equal(payload.status, 'CONFIGURED');
  assert.equal(auditEntries[0].action, 'project_connection_state_check');
  assert.equal(auditEntries[0].artifactId, 'PROJECT_A/REST_SAMPLE');
});

test('app emits request and response log entries for API calls', async () => {
  const { app, loggerEntries } = createHarness({
    clientFactory: () => ({ async list() { return [{ type: 'integration', id: 'FLOW|01.00.0000', name: 'Flow' }]; } })
  });
  const response = await invoke(app, { url: '/api/artifacts?side=source&type=integration', headers: { host: 'localhost' } });
  assert.equal(response.statusCode, 200);
  assert.equal(loggerEntries.length, 2);
  assert.equal(loggerEntries[0].tag, 'REQUEST');
  assert.equal(loggerEntries[0].path, '/api/artifacts');
  assert.equal(loggerEntries[1].tag, 'RESPONSE');
  assert.equal(loggerEntries[1].statusCode, 200);
});

test('app emits error, request, and response log entries for failures', async () => {
  const { app, loggerEntries } = createHarness({ clientFactory: () => ({}) });
  const response = await invoke(app, {
    method: 'POST',
    url: '/api/connections/source',
    headers: { host: 'localhost', 'content-type': 'application/json' },
    body: '{"label":"dev","baseUrl":"https://source.example.com","authType":"basic","username":"user","password":'
  });
  assert.equal(response.statusCode, 400);
  assert.equal(loggerEntries[0].tag, 'ERROR');
  assert.equal(loggerEntries[1].tag, 'REQUEST');
  assert.equal(loggerEntries[2].tag, 'RESPONSE');
  assert.equal(loggerEntries[2].statusCode, 400);
});

test('synchronization API previews and executes only source to target using a server-owned plan', async () => {
  const calls = [];
  const { app } = createHarness({ clientFactory: connection => ({
    list: async type => connection.role === 'source' && type === 'integration' ? [{ type, id: 'FLOW|01', name: 'Flow' }] : [],
    exportArtifact: async () => { calls.push(['export', connection.role]); return Buffer.from('archive'); },
    importArtifact: async () => { calls.push(['import', connection.role]); }
  }) });
  const headers = { host: 'localhost', 'content-type': 'application/json' };
  const preview = await invoke(app, { method: 'POST', url: '/api/synchronizations/preview', headers, body: JSON.stringify({ scope: 'integration' }) });
  assert.equal(preview.statusCode, 200);
  const plan = JSON.parse(preview.body);
  assert.equal(plan.rows[0].action, 'create');
  assert.deepEqual(calls, []);
  const started = await invoke(app, { method: 'POST', url: '/api/synchronizations', headers, body: JSON.stringify({ planId: plan.id, from: 'target', items: [{ id: 'UNREVIEWED' }] }) });
  assert.equal(started.statusCode, 202);
  const id = JSON.parse(started.body).id;
  let job;
  for (let i = 0; i < 30; i++) {
    job = JSON.parse((await invoke(app, { url: `/api/synchronizations/${id}` })).body);
    if (job.status.startsWith('completed')) break;
    await new Promise(resolve => setTimeout(resolve, 1));
  }
  assert.equal(job.status, 'completed');
  assert.deepEqual(calls, [['export', 'source'], ['import', 'target']]);
});

test('synchronization API rejects invalid scopes, missing plans and cross-origin mutations', async () => {
  const { app } = createHarness({ clientFactory: () => ({}) });
  const headers = { host: 'localhost', 'content-type': 'application/json' };
  assert.equal((await invoke(app, { method: 'POST', url: '/api/synchronizations/preview', headers, body: '{"scope":"connection"}' })).statusCode, 400);
  assert.equal((await invoke(app, { method: 'POST', url: '/api/synchronizations', headers, body: '{"planId":"unknown"}' })).statusCode, 404);
  assert.equal((await invoke(app, { method: 'POST', url: '/api/synchronizations/preview', headers: { ...headers, origin: 'https://other.example.com' }, body: '{}' })).statusCode, 403);
});

test('saved-job routes use a persistent HttpOnly ownership cookie and a reviewed plan', async () => {
  const seen = [];
  const { app } = createHarness({ clientFactory: () => ({ list: async () => [] }), syncScheduler: {
    list: owner => { seen.push(['list', owner]); return []; },
    save: async input => { seen.push(['save', input]); return { id: 'saved' }; },
    update: async (id, owner, input) => { seen.push(['update', id, owner, input]); return { id }; },
    launch: async (id, owner) => { seen.push(['run', id, owner]); return { id }; },
    remove: async (id, owner) => { seen.push(['remove', id, owner]); }
  } });
  const listed = await invoke(app, { url: '/api/sync-schedules' });
  const cookie = listed.headers['Set-Cookie'];
  assert.match(cookie, /HttpOnly; SameSite=Strict; Max-Age=31536000/);
  const headers = { host: 'localhost', 'content-type': 'application/json', cookie: cookie.split(';')[0] };
  const plan = JSON.parse((await invoke(app, { method: 'POST', url: '/api/synchronizations/preview', headers, body: '{"scope":"integration"}' })).body);
  const saved = await invoke(app, { method: 'POST', url: '/api/sync-schedules', headers, body: JSON.stringify({ planId: plan.id, name: 'Saved DR', acknowledged: true, schedule: { frequency: 'daily', time: '06:00' } }) });
  assert.equal(saved.statusCode, 201);
  assert.equal(seen[1][1].owner, seen[0][1]);
  assert.equal(seen[1][1].plan.sourceConnection.role, 'source');
  assert.equal(seen[1][1].plan.targetConnection.role, 'target');
  assert.notEqual(seen[0][1], cookie.split(';')[0].split('=')[1]);
  assert.equal((await invoke(app, { method: 'PATCH', url: '/api/sync-schedules/saved', headers, body: '{"enabled":false}' })).statusCode, 200);
  assert.equal((await invoke(app, { method: 'POST', url: '/api/sync-schedules/saved/run', headers, body: '{}' })).statusCode, 202);
  assert.equal((await invoke(app, { method: 'DELETE', url: '/api/sync-schedules/saved', headers, body: '{}' })).statusCode, 204);
  assert.equal(seen[2][2], seen[0][1]);
  assert.equal(seen[3][2], seen[0][1]);
  assert.equal(seen[4][2], seen[0][1]);
});

test('saved jobs reject unreviewed plans, non-object bodies and cross-origin schedule changes', async () => {
  const { app } = createHarness({ clientFactory: () => ({}), syncScheduler: { list: () => [] } });
  const headers = { host: 'localhost', 'content-type': 'application/json' };
  assert.equal((await invoke(app, { method: 'POST', url: '/api/sync-schedules', headers, body: '{"planId":"fake"}' })).statusCode, 404);
  assert.equal((await invoke(app, { method: 'PATCH', url: '/api/sync-schedules/fake', headers, body: 'null' })).statusCode, 400);
  assert.equal((await invoke(app, { method: 'PATCH', url: '/api/sync-schedules/fake', headers: { ...headers, origin: 'https://other.example.com' }, body: '{}' })).statusCode, 403);
});
