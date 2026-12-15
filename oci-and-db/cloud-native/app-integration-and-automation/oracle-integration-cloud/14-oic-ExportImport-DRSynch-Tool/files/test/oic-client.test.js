import test from 'node:test';
import assert from 'node:assert/strict';
import { OicClient } from '../src/oic-client.js';

const connection = { baseUrl: 'https://oic.example.com', instanceName: 'instance', authType: 'bearer', secret: 'token', label: 'OIC' };

test('artifact listing follows pagination and normalizes integrations', async () => {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    const offset = Number(url.searchParams.get('offset'));
    const items = offset === 0
      ? Array.from({ length: 100 }, (_, i) => ({ code: `FLOW_${i}`, version: '01.00.0000', name: `Flow ${i}`, status: 'CONFIGURED' }))
      : [{ id: 'LAST|02.00.0000', name: 'Last flow', status: 'ACTIVATED' }];
    return new Response(JSON.stringify({ items, hasMore: offset === 0 }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const items = await new OicClient(connection, { fetchImpl }).list('integration');
  assert.equal(calls.length, 2);
  assert.equal(items.length, 101);
  assert.equal(items[0].id, 'FLOW_0|01.00.0000');
  assert.equal(calls[0].searchParams.get('integrationInstance'), 'instance');
});

test('connection listing follows pagination and normalizes connection status', async () => {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    const offset = Number(url.searchParams.get('offset'));
    const items = offset === 0
      ? Array.from({ length: 100 }, (_, i) => ({ id: `CONN_${i}`, name: `Connection ${i}`, status: 'CONFIGURED', adapterType: { displayName: 'REST Adapter' } }))
      : [{ id: 'CONN_LAST', name: 'Last connection', status: 'INPROGRESS', role: 'TARGET' }];
    return new Response(JSON.stringify({ items, hasMore: offset === 0 }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const items = await new OicClient(connection, { fetchImpl }).list('connection');
  assert.equal(calls.length, 2);
  assert.equal(items.length, 101);
  assert.equal(items[0].type, 'connection');
  assert.equal(items[0].version, 'REST Adapter');
  assert.equal(items.at(-1).status, 'INPROGRESS');
});

test('listing surfaces authentication failures without exposing the token', async () => {
  const client = new OicClient(connection, { fetchImpl: async () => new Response('Unauthorized for token details', { status: 401 }) });
  await assert.rejects(client.list('project'), error => {
    assert.equal(error.code, 'AUTHENTICATION_FAILED');
    assert.doesNotMatch(error.message, /token/);
    return true;
  });
});

test('export and import use archive endpoints and replace semantics', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: url.pathname, method: init.method, body: init.body });
    if (init.method === 'GET') return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'application/octet-stream' } });
    return new Response(null, { status: 204 });
  };
  const client = new OicClient(connection, { fetchImpl });
  const artifact = { type: 'integration', id: 'HELLO|01.00.0000', name: 'Hello' };
  const archive = await client.exportArtifact(artifact);
  await client.importArtifact(artifact, archive, true);
  assert.equal(calls[0].url, '/ic/api/integration/v1/integrations/HELLO%7C01.00.0000/archive');
  assert.equal(calls[1].url, '/ic/api/integration/v1/integrations/archive');
  assert.equal(calls[1].method, 'PUT');
  assert.ok(calls[1].body instanceof FormData);
});

test('project overwrite restores its backup when replacement import fails', async () => {
  const calls = [];
  let archivePosts = 0;
  const fetchImpl = async (url, init) => {
    calls.push([init.method, url.pathname]);
    if (url.pathname.endsWith('/PROJECT/archive')) return new Response(new Uint8Array([9, 9]), { status: 200 });
    if (init.method === 'DELETE') return new Response(null, { status: 204 });
    if (url.pathname.endsWith('/projects/archive')) {
      archivePosts += 1;
      return archivePosts === 1 ? new Response('failed', { status: 500 }) : new Response(null, { status: 204 });
    }
    throw new Error('unexpected request');
  };
  const client = new OicClient(connection, { fetchImpl });
  await assert.rejects(
    client.importArtifact({ type: 'project', id: 'PROJECT', name: 'Project' }, Buffer.from('new'), true),
    error => error.code === 'PROJECT_REPLACE_FAILED'
  );
  assert.deepEqual(calls.map(call => call[0]), ['POST', 'DELETE', 'POST', 'POST']);
});

test('OAuth client credentials are exchanged server-side and the token is cached', async () => {
  const calls = [];
  const oauthConnection = {
    baseUrl: 'https://oic.example.com', instanceName: '', authType: 'oauth_client_credentials',
    tokenUrl: 'https://identity.example.com/oauth2/v1/token', clientId: 'client-id', clientSecret: 'client-secret', scope: 'oic.scope'
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith(oauthConnection.tokenUrl)) {
      return new Response(JSON.stringify({ access_token: 'temporary-access-token', token_type: 'Bearer', expires_in: 3600 }), { status: 200 });
    }
    assert.equal(init.headers.Authorization, 'Bearer temporary-access-token');
    return new Response(JSON.stringify({ items: [] }), { status: 200 });
  };
  const client = new OicClient(oauthConnection, { fetchImpl });
  await client.list('integration');
  await client.list('project');
  assert.equal(calls.filter(call => call.url.startsWith(oauthConnection.tokenUrl)).length, 1);
  const tokenCall = calls[0];
  assert.equal(tokenCall.init.method, 'POST');
  assert.equal(tokenCall.init.headers.Authorization, `Basic ${Buffer.from('client-id:client-secret').toString('base64')}`);
  assert.equal(tokenCall.init.body.get('grant_type'), 'client_credentials');
  assert.equal(tokenCall.init.body.get('scope'), 'oic.scope');
});

test('OAuth token errors are clear and redact client credentials', async () => {
  const oauthConnection = {
    baseUrl: 'https://oic.example.com', authType: 'oauth_client_credentials', tokenUrl: 'https://identity.example.com/oauth2/v1/token',
    clientId: 'visible-client', clientSecret: 'never-expose-this', scope: 'scope'
  };
  const client = new OicClient(oauthConnection, { fetchImpl: async () => new Response(JSON.stringify({ error: 'invalid_client', error_description: 'never-expose-this is invalid' }), { status: 401 }) });
  await assert.rejects(client.list('integration'), error => {
    assert.equal(error.code, 'OAUTH_TOKEN_ERROR');
    assert.doesNotMatch(`${error.message} ${error.details}`, /never-expose-this/);
    return true;
  });
});

test('instance-specific OIC redirects resolve to the trusted design host and canonical instance name', async () => {
  const redirectedConnection = {
    baseUrl: 'https://tenant-fr.integration.eu-frankfurt-1.ocp.oraclecloud.com', instanceName: 'short-name',
    authType: 'bearer', secret: 'token', label: 'OIC'
  };
  const urls = [];
  const fetchImpl = async url => {
    urls.push(new URL(url));
    if (urls.length === 1) {
      return new Response(null, {
        status: 307,
        headers: { location: 'https://design.integration.eu-frankfurt-1.ocp.oraclecloud.com/ic/api/integration/v1/integrations?limit=1&integrationInstance=short-name&integrationInstance=tenant-fr' }
      });
    }
    return new Response(JSON.stringify({ items: [] }), { status: 200 });
  };
  const client = new OicClient(redirectedConnection, { fetchImpl });
  await client.validate();
  assert.equal(urls[1].hostname, 'design.integration.eu-frankfurt-1.ocp.oraclecloud.com');
  assert.deepEqual(urls[1].searchParams.getAll('integrationInstance'), ['tenant-fr']);
  assert.equal(redirectedConnection.resolvedBaseUrl, 'https://design.integration.eu-frankfurt-1.ocp.oraclecloud.com');
  assert.equal(redirectedConnection.resolvedInstanceName, 'tenant-fr');
});

test('OIC redirects to unrelated hosts are rejected', async () => {
  const client = new OicClient(connection, {
    fetchImpl: async () => new Response(null, { status: 307, headers: { location: 'https://attacker.example.net/ic/api/integration/v1/integrations' } })
  });
  await assert.rejects(client.validate(), error => error.code === 'UNSAFE_OIC_REDIRECT');
});

test('deletion uses the correct encoded OIC artifact endpoint', async () => {
  const calls = [];
  const client = new OicClient(connection, {
    fetchImpl: async (url, init) => { calls.push([new URL(url).pathname, init.method]); return new Response(null, { status: 204 }); }
  });
  await client.deleteArtifact({ type: 'integration', id: 'FLOW|01.00.0000' });
  await client.deleteArtifact({ type: 'project', id: 'MY_PROJECT' });
  assert.deepEqual(calls, [
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'DELETE'],
    ['/ic/api/integration/v1/projects/MY_PROJECT', 'DELETE']
  ]);
});

test('project integrations fall back to project detail payloads', async () => {
  const calls = [];
  const client = new OicClient(connection, {
    fetchImpl: async (url, init) => {
      calls.push([new URL(url).pathname, init.method]);
      if (calls.length === 1) return new Response('missing', { status: 404 });
      return new Response(JSON.stringify({
        integrations: [{ code: 'FLOW_A', version: '01.00.0000', name: 'Flow A', status: 'ACTIVATED' }]
      }), { status: 200 });
    }
  });
  const items = await client.listProjectIntegrations('PROJECT_A');
  assert.deepEqual(calls, [
    ['/ic/api/integration/v1/projects/PROJECT_A/integrations', 'GET'],
    ['/ic/api/integration/v1/projects/PROJECT_A', 'GET']
  ]);
  assert.equal(items[0].id, 'FLOW_A|01.00.0000');
});

test('project connections list and normalize adapter details', async () => {
  const calls = [];
  const client = new OicClient(connection, {
    fetchImpl: async (url, init) => {
      calls.push([new URL(url).pathname, init.method, new URL(url).searchParams.get('offset')]);
      return new Response(JSON.stringify({
        items: [{ id: 'REST_SAMPLE', name: 'REST Sample', status: 'CONFIGURED', adapterType: { displayName: 'REST Adapter' } }]
      }), { status: 200 });
    }
  });
  const items = await client.listProjectConnections('PROJECT_A');
  assert.deepEqual(calls, [['/ic/api/integration/v1/projects/PROJECT_A/connections', 'GET', '0']]);
  assert.equal(items[0].id, 'REST_SAMPLE');
  assert.equal(items[0].version, 'REST Adapter');
});

test('connection test uses the OIC test endpoint', async () => {
  const calls = [];
  const client = new OicClient(connection, {
    fetchImpl: async (url, init) => {
      calls.push([new URL(url).pathname, init.method]);
      return new Response(null, { status: 204 });
    }
  });
  const result = await client.testConnection('REST_SAMPLE');
  assert.deepEqual(calls, [['/ic/api/integration/v1/connections/REST_SAMPLE/test', 'POST']]);
  assert.equal(result.status, 'CONFIGURED');
});

test('project connection test uses the project-scoped OIC test endpoint', async () => {
  const calls = [];
  const client = new OicClient(connection, {
    fetchImpl: async (url, init) => {
      calls.push([new URL(url).pathname, init.method]);
      return new Response(null, { status: 204 });
    }
  });
  const result = await client.testProjectConnection('PROJECT_A', 'REST_SAMPLE');
  assert.deepEqual(calls, [['/ic/api/integration/v1/projects/PROJECT_A/connections/REST_SAMPLE/test', 'POST']]);
  assert.equal(result.status, 'CONFIGURED');
});

test('integration activation falls back across endpoint variants', async () => {
  const calls = [];
  const client = new OicClient(connection, {
    fetchImpl: async (url, init) => {
      calls.push([new URL(url).pathname, init.method]);
      if (new URL(url).pathname === '/ic/api/integration/v1/integrations') {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (calls.length === 4) {
        return new Response(`{"status":"HTTP 400 Bad Request","title":"Missing information from the request header: 'X-HTTP-Method-Override= PATCH'."}`, { status: 400 });
      }
      return calls.length < 5 ? new Response('missing', { status: 404 }) : new Response(null, { status: 204 });
    }
  });
  const result = await client.setIntegrationActivation('FLOW|01.00.0000', 'activate');
  assert.equal(result.status, 'ACTIVATED');
  assert.deepEqual(calls, [
    ['/ic/api/integration/v1/integrations', 'GET'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000/activate', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000/activation', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'POST']
  ]);
});

test('integration deactivation retries with code-only identifier and put fallback', async () => {
  const calls = [];
  const client = new OicClient(connection, {
    fetchImpl: async (url, init) => {
      calls.push([new URL(url).pathname, init.method]);
      const pathname = new URL(url).pathname;
      if (pathname === '/ic/api/integration/v1/integrations') {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (pathname.includes('GUID_123')) return new Response('missing', { status: 404 });
      if (pathname.includes('FLOW%7C01.00.0000')) return new Response('missing', { status: 404 });
      if (pathname.endsWith('/FLOW/deactivate')) return new Response('missing', { status: 404 });
      if (pathname.endsWith('/FLOW/activation')) return new Response('missing', { status: 404 });
      if (pathname.endsWith('/FLOW') && init.method === 'PATCH') return new Response('missing', { status: 404 });
      return new Response(null, { status: 204 });
    }
  });
  const result = await client.setIntegrationActivation({ id: 'GUID_123', code: 'FLOW', version: '01.00.0000', name: 'Flow' }, 'deactivate');
  assert.equal(result.status, 'CONFIGURED');
  assert.deepEqual(calls, [
    ['/ic/api/integration/v1/integrations', 'GET'],
    ['/ic/api/integration/v1/integrations/GUID_123/deactivate', 'POST'],
    ['/ic/api/integration/v1/integrations/GUID_123/activation', 'DELETE'],
    ['/ic/api/integration/v1/integrations/GUID_123', 'POST'],
    ['/ic/api/integration/v1/integrations/GUID_123', 'POST'],
    ['/ic/api/integration/v1/integrations/GUID_123', 'POST'],
    ['/ic/api/integration/v1/integrations/GUID_123', 'PATCH'],
    ['/ic/api/integration/v1/integrations/GUID_123', 'PUT'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000/deactivate', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000/activation', 'DELETE'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'PATCH'],
    ['/ic/api/integration/v1/integrations/FLOW%7C01.00.0000', 'PUT'],
    ['/ic/api/integration/v1/integrations/FLOW/deactivate', 'POST'],
    ['/ic/api/integration/v1/integrations/FLOW/activation', 'DELETE'],
    ['/ic/api/integration/v1/integrations/FLOW', 'POST']
  ]);
});

test('project integration inventory includes active members on later pages', async () => {
  const offsets = [];
  const client = new OicClient(connection, { fetchImpl: async url => {
    const offset = Number(url.searchParams.get('offset'));
    offsets.push(offset);
    return new Response(JSON.stringify({ items: offset === 0
      ? Array.from({ length: 100 }, (_, i) => ({ id: `FLOW${i}`, status: 'CONFIGURED' }))
      : [{ id: 'ACTIVE_LAST', status: 'ACTIVATED' }], hasMore: offset === 0 }));
  } });
  const items = await client.listProjectIntegrations('PROJECT');
  assert.deepEqual(offsets, [0, 100]);
  assert.equal(items.length, 101);
  assert.equal(items.at(-1).status, 'ACTIVATED');
});

test('inventory pagination limit fails instead of returning incomplete data', async () => {
  const client = new OicClient(connection, { fetchImpl: async () => new Response(JSON.stringify({ items: [], hasMore: true })) });
  await assert.rejects(client.list('integration'), { code: 'INCOMPLETE_INVENTORY' });
  await assert.rejects(client.listProjectIntegrations('PROJECT'), { code: 'INCOMPLETE_INVENTORY' });
});
