import { AppError } from './errors.js';

function asItems(payload) {
  if (Array.isArray(payload)) return payload;
  for (const key of ['items', 'integrations', 'projects']) if (Array.isArray(payload?.[key])) return payload[key];
  return [];
}

function projectItems(payload) {
  if (Array.isArray(payload?.integrations)) return payload.integrations;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.artifacts)) return payload.artifacts;
  if (Array.isArray(payload?.components)) return payload.components;
  if (Array.isArray(payload?.project?.integrations)) return payload.project.integrations;
  return [];
}

function connectionItems(payload) {
  if (Array.isArray(payload?.connections)) return payload.connections;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.artifacts)) return payload.artifacts;
  if (Array.isArray(payload?.project?.connections)) return payload.project.connections;
  return [];
}

function text(value) { return value === undefined || value === null ? '' : String(value); }

function unique(values) { return [...new Set(values.filter(Boolean))]; }

function integrationCandidates(integration) {
  const id = text(integration?.id);
  const code = text(integration?.code);
  const version = text(integration?.version);
  const name = text(integration?.name);
  return unique([
    id,
    code && version ? `${code}|${version}` : '',
    code,
    name
  ]);
}

function matchesIntegration(integration, candidate) {
  const wanted = new Set(integrationCandidates(candidate).map(value => value.toLowerCase()));
  return integrationCandidates(integration).some(value => wanted.has(value.toLowerCase()));
}

function isFallbackableActivationError(error) {
  if (!(error instanceof AppError) || error.code !== 'OIC_API_ERROR') return false;
  if ([404, 405].includes(error.oicStatus)) return true;
  return error.oicStatus === 400 && /X-HTTP-Method-Override/i.test(text(error.details));
}

export class OicClient {
  constructor(connection, { fetchImpl = globalThis.fetch, maxArchiveBytes = 250 * 1024 * 1024, allowedHosts = new Set() } = {}) {
    this.connection = connection;
    this.fetch = fetchImpl;
    this.maxArchiveBytes = maxArchiveBytes;
    this.allowedHosts = allowedHosts;
  }

  async authHeader() {
    const { authType, username, secret } = this.connection;
    if (authType === 'oauth_client_credentials') return `Bearer ${await this.accessToken()}`;
    return authType === 'bearer'
      ? `Bearer ${secret}`
      : `Basic ${Buffer.from(`${username}:${secret}`, 'utf8').toString('base64')}`;
  }

  async accessToken() {
    const connection = this.connection;
    if (connection.accessToken && connection.accessTokenExpiresAt > Date.now() + 30_000) return connection.accessToken;
    if (connection.tokenPromise) return connection.tokenPromise;
    connection.tokenPromise = this.requestAccessToken();
    try { return await connection.tokenPromise; } finally { delete connection.tokenPromise; }
  }

  async requestAccessToken() {
    const { tokenUrl, clientId, clientSecret, scope } = this.connection;
    const body = new URLSearchParams({ grant_type: 'client_credentials', scope });
    let response;
    try {
      response = await this.fetch(tokenUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
        },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(30_000)
      });
    } catch (error) {
      throw new AppError('Could not reach the OAuth token endpoint.', { code: 'OAUTH_TOKEN_UNREACHABLE', status: 502, cause: error });
    }
    const raw = await response.text();
    let payload;
    try { payload = raw ? JSON.parse(raw) : {}; } catch {
      throw new AppError('The OAuth token endpoint returned invalid JSON.', { code: 'INVALID_TOKEN_RESPONSE', status: 502 });
    }
    if (!response.ok) {
      let detail = text(payload.error_description || payload.error || '').replace(/\s+/g, ' ').slice(0, 300);
      for (const sensitive of [clientSecret, clientId]) if (sensitive) detail = detail.split(sensitive).join('[redacted]');
      throw new AppError('OAuth client-credentials authentication failed.', { code: 'OAUTH_TOKEN_ERROR', status: 401, details: detail || undefined });
    }
    if (typeof payload.access_token !== 'string' || !payload.access_token) {
      throw new AppError('The OAuth token response did not contain an access token.', { code: 'INVALID_TOKEN_RESPONSE', status: 502 });
    }
    const expiresIn = Number(payload.expires_in);
    const lifetimeMs = Number.isFinite(expiresIn) && expiresIn > 0 ? Math.min(expiresIn, 86_400) * 1000 : 3_600_000;
    this.connection.accessToken = payload.access_token;
    this.connection.accessTokenExpiresAt = Date.now() + lifetimeMs;
    return payload.access_token;
  }

  url(path, params = {}) {
    const url = new URL(path, this.connection.resolvedBaseUrl || this.connection.baseUrl);
    const instanceName = this.connection.resolvedInstanceName || this.connection.instanceName;
    if (instanceName) url.searchParams.set('integrationInstance', instanceName);
    for (const [key, value] of Object.entries(params)) if (value !== '' && value !== undefined) url.searchParams.set(key, String(value));
    return url;
  }

  safeRedirect(from, location) {
    let target;
    try { target = new URL(location, from); } catch {
      throw new AppError('OIC returned an invalid redirect.', { code: 'INVALID_OIC_REDIRECT', status: 502 });
    }
    const source = new URL(from);
    const suffix = hostname => {
      const marker = hostname.indexOf('.integration.');
      return marker >= 0 ? hostname.slice(marker) : null;
    };
    const sameOracleOicService = suffix(source.hostname) && suffix(source.hostname) === suffix(target.hostname);
    const explicitlyAllowed = this.allowedHosts?.has(target.hostname.toLowerCase());
    if (target.protocol !== 'https:' || target.username || target.password || target.hash || target.pathname !== source.pathname || !(target.hostname === source.hostname || sameOracleOicService || explicitlyAllowed)) {
      throw new AppError('OIC redirected to an untrusted endpoint.', { code: 'UNSAFE_OIC_REDIRECT', status: 502 });
    }
    const instanceNames = target.searchParams.getAll('integrationInstance');
    if (instanceNames.length) {
      const canonical = instanceNames.at(-1);
      target.searchParams.delete('integrationInstance');
      target.searchParams.set('integrationInstance', canonical);
      this.connection.resolvedInstanceName = canonical;
    }
    this.connection.resolvedBaseUrl = target.origin;
    return target;
  }

  async request(path, { method = 'GET', headers = {}, body, params, binary = false } = {}) {
    const authorization = await this.authHeader();
    const requestOptions = {
      method,
      headers: { Accept: binary ? 'application/octet-stream' : 'application/json', Authorization: authorization, ...headers },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000)
    };
    const initialUrl = this.url(path, params);
    let response;
    try {
      response = await this.fetch(initialUrl, requestOptions);
      if ([301, 302, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) throw new AppError('OIC returned a redirect without a destination.', { code: 'INVALID_OIC_REDIRECT', status: 502 });
        response = await this.fetch(this.safeRedirect(initialUrl, location), requestOptions);
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('Could not reach the OIC instance.', { code: 'OIC_UNREACHABLE', status: 502, cause: error });
    }
    if (!response.ok) {
      let detail = '';
      try {
        detail = (await response.text()).replace(/\s+/g, ' ').slice(0, 500);
        for (const sensitive of [this.connection.secret, this.connection.username, this.connection.clientSecret, this.connection.clientId, this.connection.accessToken]) {
          if (sensitive) detail = detail.split(sensitive).join('[redacted]');
        }
      } catch {}
      const authentication = response.status === 401 || response.status === 403;
      throw new AppError(
        authentication ? 'OIC rejected the supplied credentials or permissions.' : `OIC API request failed with status ${response.status}.`,
        { code: authentication ? 'AUTHENTICATION_FAILED' : 'OIC_API_ERROR', status: authentication ? 401 : 502, details: detail || undefined, oicStatus: response.status }
      );
    }
    if (binary) {
      const declared = Number(response.headers.get('content-length') || 0);
      if (declared > this.maxArchiveBytes) throw new AppError('The exported archive exceeds the configured size limit.', { code: 'ARCHIVE_TOO_LARGE', status: 413 });
      if (!response.body) return Buffer.alloc(0);
      const reader = response.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > this.maxArchiveBytes) {
          await reader.cancel();
          throw new AppError('The exported archive exceeds the configured size limit.', { code: 'ARCHIVE_TOO_LARGE', status: 413 });
        }
        chunks.push(Buffer.from(value));
      }
      return Buffer.concat(chunks, received);
    }
    if (response.status === 204) return null;
    const raw = await response.text();
    if (!raw) return null;
    try { return JSON.parse(raw); } catch {
      throw new AppError('OIC returned an invalid JSON response.', { code: 'INVALID_OIC_RESPONSE', status: 502 });
    }
  }

  async validate() {
    await this.request('/ic/api/integration/v1/integrations', { params: { limit: 1, offset: 0 } });
    return { connected: true, label: this.connection.label, baseUrl: this.connection.baseUrl };
  }

  async list(type) {
    const path = type === 'integration'
      ? '/ic/api/integration/v1/integrations'
      : type === 'project'
        ? '/ic/api/integration/v1/projects'
        : '/ic/api/integration/v1/connections';
    const all = [];
    for (let offset = 0; offset < 10_000; offset += 100) {
      const payload = await this.request(path, { params: { limit: 100, offset } });
      const page = asItems(payload);
      all.push(...page);
      const hasMore = payload?.hasMore === true || payload?.hasMore === 'true';
      if (page.length < 100 && !hasMore) return all.map(item => this.normalize(type, item));
    }
    throw new AppError('OIC inventory exceeds the supported pagination limit.', { code: 'INCOMPLETE_INVENTORY', status: 502 });
  }

  normalize(type, item) {
    if (!item || typeof item !== 'object') item = { id: text(item), name: text(item) };
    if (type === 'integration') {
      const code = text(item.code || item.identifier || item.name);
      const version = text(item.version || item.revision);
      const id = text(item.id || (version ? `${code}|${version}` : code));
      return { type, id, name: text(item.name || code || id), code, version, status: text(item.status || item.state), updatedAt: item.lastUpdated || item.updated || item.lastModified || null };
    }
    if (type === 'connection') {
      const id = text(item.id || item.code || item.identifier || item.name);
      return {
        type,
        id,
        name: text(item.name || item.displayName || id),
        code: text(item.code || id),
        version: text(item.adapterType?.displayName || item.adapter?.displayName || item.adapterType?.name || item.adapter?.name || item.role),
        status: text(item.status || item.state || item.lifecycleState),
        updatedAt: item.lastUpdated || item.updated || item.lastModified || null
      };
    }
    const id = text(item.id || item.code || item.identifier || item.name);
    return { type, id, name: text(item.name || item.displayName || id), code: text(item.code || id), version: text(item.label || item.version || item.revision), status: text(item.status || item.state || item.lifecycleState), updatedAt: item.lastUpdated || item.updated || item.lastModified || null };
  }

  async exportArtifact(artifact) {
    const id = encodeURIComponent(artifact.id);
    return artifact.type === 'integration'
      ? this.request(`/ic/api/integration/v1/integrations/${id}/archive`, { binary: true })
      : this.request(`/ic/api/integration/v1/projects/${id}/archive`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: artifact.name, code: artifact.id, type: 'DEVELOPED', builtBy: '', ...(artifact.version ? { label: artifact.version } : {}) }), binary: true });
  }

  async importArtifact(artifact, archive, overwrite = false) {
    const collection = artifact.type === 'integration' ? 'integrations' : 'projects';
    if (artifact.type === 'project' && overwrite) {
      const backup = await this.exportArtifact(artifact);
      await this.request(`/ic/api/integration/v1/projects/${encodeURIComponent(artifact.id)}`, { method: 'DELETE' });
      try {
        return await this.uploadArchive(artifact, archive, 'POST');
      } catch (error) {
        try { await this.uploadArchive(artifact, backup, 'POST'); } catch (rollbackError) {
          throw new AppError('Project replacement failed and the destination backup could not be restored. Administrator action is required.', { code: 'PROJECT_ROLLBACK_FAILED', status: 502, cause: rollbackError });
        }
        throw new AppError('Project replacement failed; the original destination project was restored.', { code: 'PROJECT_REPLACE_FAILED', status: 502, cause: error });
      }
    }
    return this.uploadArchive(artifact, archive, overwrite ? 'PUT' : 'POST');
  }

  async uploadArchive(artifact, archive, method) {
    const collection = artifact.type === 'integration' ? 'integrations' : 'projects';
    const extension = artifact.type === 'integration' ? 'iar' : 'car';
    const form = new FormData();
    form.append('file', new Blob([archive], { type: 'application/octet-stream' }), `${artifact.id.replace(/[^\w.-]/g, '_')}.${extension}`);
    return this.request(`/ic/api/integration/v1/${collection}/archive`, { method, body: form });
  }

  async deleteArtifact(artifact) {
    const collection = artifact.type === 'integration' ? 'integrations' : 'projects';
    return this.request(`/ic/api/integration/v1/${collection}/${encodeURIComponent(artifact.id)}`, { method: 'DELETE' });
  }

  async listProjectIntegrations(projectId) {
    const encodedId = encodeURIComponent(projectId);
    const all = [];
    for (let offset = 0; offset < 10_000; offset += 100) {
      const readPage = () => this.request(`/ic/api/integration/v1/projects/${encodedId}/integrations`, { params: { limit: 100, offset } });
      const payload = offset === 0 ? await this.requestWithFallback([
        readPage, () => this.request(`/ic/api/integration/v1/projects/${encodedId}`)
      ]) : await readPage();
      const page = projectItems(payload);
      all.push(...page);
      const hasMore = payload?.hasMore === true || payload?.hasMore === 'true';
      if (page.length < 100 && !hasMore) return all.map(item => this.normalize('integration', item));
    }
    throw new AppError('Project inventory exceeds the supported pagination limit.', { code: 'INCOMPLETE_INVENTORY', status: 502 });
  }

  async listProjectConnections(projectId) {
    const encodedId = encodeURIComponent(projectId);
    const all = [];
    for (let offset = 0; offset < 10_000; offset += 100) {
      const payload = await this.request(`/ic/api/integration/v1/projects/${encodedId}/connections`, { params: { limit: 100, offset } });
      const page = connectionItems(payload);
      all.push(...page);
      const hasMore = payload?.hasMore === true || payload?.hasMore === 'true';
      if (page.length < 100 && !hasMore) break;
    }
    return all.map(item => this.normalize('connection', item));
  }

  async testConnection(connectionId) {
    const encodedId = encodeURIComponent(connectionId);
    await this.request(`/ic/api/integration/v1/connections/${encodedId}/test`, { method: 'POST' });
    return { id: connectionId, status: 'CONFIGURED' };
  }

  async testProjectConnection(projectId, connectionId) {
    const encodedProjectId = encodeURIComponent(projectId);
    const encodedConnectionId = encodeURIComponent(connectionId);
    await this.request(`/ic/api/integration/v1/projects/${encodedProjectId}/connections/${encodedConnectionId}/test`, { method: 'POST' });
    return { id: connectionId, status: 'CONFIGURED' };
  }

  async resolveIntegration(integration) {
    const listed = await this.list('integration');
    return listed.find(item => matchesIntegration(item, integration)) || integration;
  }

  async setIntegrationActivation(integration, action) {
    if (typeof integration === 'string') integration = { id: integration };
    try {
      integration = await this.resolveIntegration(integration);
    } catch {}
    const integrationId = text(integration?.id);
    const desired = action === 'activate' ? 'ACTIVATED' : 'CONFIGURED';
    const variants = integrationCandidates(integration);
    await this.requestWithFallback(variants.flatMap(variant => {
      const encodedId = encodeURIComponent(variant);
      return action === 'activate'
        ? [
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}/activate`, { method: 'POST' }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}/activation`, { method: 'POST' }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-HTTP-Method-Override': 'PATCH' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-HTTP-Method-Override': 'PUT' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            })
          ]
        : [
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}/deactivate`, { method: 'POST' }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}/activation`, { method: 'DELETE' }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-HTTP-Method-Override': 'PATCH' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-HTTP-Method-Override': 'PUT' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            }),
            () => this.request(`/ic/api/integration/v1/integrations/${encodedId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: desired, code: integration.code, version: integration.version, name: integration.name })
            })
          ];
    }));
    return { id: integrationId, status: desired };
  }

  async requestWithFallback(attempts) {
    let lastError;
    for (const attempt of attempts) {
      try {
        return await attempt();
      } catch (error) {
        lastError = error;
        if (!isFallbackableActivationError(error)) throw error;
      }
    }
    throw lastError;
  }
}
