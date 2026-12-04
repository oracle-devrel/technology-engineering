import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError, publicError } from './errors.js';
import { readCookie } from './session-store.js';
import { validateArtifacts, validateConnection } from './validation.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function securityHeaders(production) {
  return {
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://www.oracle.com; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cache-Control': 'no-store',
    ...(production ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {})
  };
}

async function jsonBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 128 * 1024) throw new AppError('Request body is too large.', { code: 'PAYLOAD_TOO_LARGE', status: 413 });
    chunks.push(chunk);
  }
  if (!length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {
    throw new AppError('Request body must be valid JSON.', { code: 'INVALID_JSON', status: 400 });
  }
}

function send(res, status, payload, headers = {}) {
  const body = payload === null ? '' : JSON.stringify(payload);
  const finalHeaders = { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...headers };
  res.writeHead(status, finalHeaders);
  res.end(body);
  return { body, headers: finalHeaders };
}

function injectTemplate(content, replacements) {
  let html = content.toString('utf8');
  for (const [placeholder, value] of Object.entries(replacements)) html = html.replaceAll(placeholder, value);
  return Buffer.from(html, 'utf8');
}

export function createApp({ config, sessions, clientFactory, transferService, deletionService, syncService, syncScheduler, auditLog, logger, appMeta }) {
  return async function handler(req, res) {
    const startedAt = process.hrtime.bigint();
    const requestId = crypto.randomUUID();
    const requestMeta = {
      requestId,
      method: req.method,
      path: '',
      query: '',
      headers: req.headers,
      remoteAddress: req.socket?.remoteAddress || ''
    };
    let requestBody;
    let requestLogged = false;
    const headers = securityHeaders(config.production);
    for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
    res.setHeader('X-Request-Id', requestId);

    async function logRequestOnce() {
      if (!logger || requestLogged) return;
      requestLogged = true;
      await logger.request({ ...requestMeta, body: requestBody });
    }

    function durationMs() {
      return Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    }

    async function sendJson(status, payload, extraHeaders = {}) {
      await logRequestOnce();
      const { body, headers: responseHeaders } = send(res, status, payload, extraHeaders);
      if (logger) {
        await logger.response({
          requestId,
          method: req.method,
          path: requestMeta.path,
          statusCode: status,
          durationMs: durationMs(),
          headers: responseHeaders,
          body
        });
      }
      return null;
    }

    async function sendStatic(status, content, extraHeaders) {
      await logRequestOnce();
      res.writeHead(status, extraHeaders);
      if (req.method === 'HEAD') res.end(); else res.end(content);
      if (logger) {
        await logger.response({
          requestId,
          method: req.method,
          path: requestMeta.path,
          statusCode: status,
          durationMs: durationMs(),
          headers: extraHeaders,
          body: req.method === 'HEAD' ? null : { kind: 'static', bytes: content.length }
        });
      }
      return null;
    }

    async function parseJsonBody() {
      requestBody = await jsonBody(req);
      if (!requestBody || typeof requestBody !== 'object' || Array.isArray(requestBody)) throw new AppError('Request body must be a JSON object.', { code: 'VALIDATION_ERROR', status: 400 });
      return requestBody;
    }

    try {
      const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      requestMeta.path = requestUrl.pathname;
      requestMeta.query = requestUrl.search;
      let sessionCookie;
      let session = sessions.get(readCookie(req.headers.cookie, 'oic_session'));
      if (!session) {
        session = sessions.create();
        sessionCookie = `oic_session=${session.id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(config.sessionTtlMs / 1000)}${config.production ? '; Secure' : ''}`;
        res.setHeader('Set-Cookie', sessionCookie);
      }

      if (requestUrl.pathname.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(req.method)) {
          const origin = req.headers.origin;
          if (origin && origin !== `http${config.production ? 's' : ''}://${req.headers.host}`) {
            throw new AppError('Cross-origin request rejected.', { code: 'CSRF_REJECTED', status: 403 });
          }
          if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
            throw new AppError('Content-Type must be application/json.', { code: 'INVALID_CONTENT_TYPE', status: 415 });
          }
        }
        const parts = requestUrl.pathname.split('/').filter(Boolean);

        if (req.method === 'GET' && requestUrl.pathname === '/api/connections') {
          const result = {};
          for (const side of ['source', 'target']) {
            const c = session.connections.get(side);
            result[side] = c ? { connected: true, label: c.label, baseUrl: c.baseUrl, authType: c.authType } : { connected: false };
          }
          return sendJson(200, result);
        }

        if (parts[1] === 'connections' && ['source', 'target'].includes(parts[2])) {
          const side = parts[2];
          if (req.method === 'POST') {
            const connection = validateConnection(await parseJsonBody(), config);
            const result = await clientFactory(connection).validate();
            session.connections.set(side, connection);
            await auditLog.record({ actorId: session.auditId, action: 'connection_validated', side, status: 'succeeded', host: new URL(connection.baseUrl).hostname });
            return sendJson(200, result);
          }
          if (req.method === 'DELETE') {
            session.connections.delete(side);
            return sendJson(204, null);
          }
        }

        if (req.method === 'GET' && requestUrl.pathname === '/api/artifacts') {
          const side = requestUrl.searchParams.get('side');
          const type = requestUrl.searchParams.get('type');
          if (!['integration', 'project', 'connection'].includes(type)) throw new AppError('Invalid artifact type.', { code: 'VALIDATION_ERROR', status: 400 });
          const connection = sessions.requireConnection(session, side);
          return sendJson(200, { items: await clientFactory(connection).list(type) });
        }

        if (req.method === 'GET' && parts[1] === 'projects' && parts[3] === 'integrations' && parts.length === 4) {
          const side = requestUrl.searchParams.get('side');
          if (!['source', 'target'].includes(side)) throw new AppError('Invalid instance side.', { code: 'VALIDATION_ERROR', status: 400 });
          const connection = sessions.requireConnection(session, side);
          return sendJson(200, { items: await clientFactory(connection).listProjectIntegrations(decodeURIComponent(parts[2])) });
        }

        if (req.method === 'GET' && parts[1] === 'projects' && parts[3] === 'connections' && parts.length === 4) {
          const side = requestUrl.searchParams.get('side');
          if (!['source', 'target'].includes(side)) throw new AppError('Invalid instance side.', { code: 'VALIDATION_ERROR', status: 400 });
          const connection = sessions.requireConnection(session, side);
          return sendJson(200, { items: await clientFactory(connection).listProjectConnections(decodeURIComponent(parts[2])) });
        }

        if (req.method === 'POST' && parts[1] === 'integrations' && parts[3] === 'activation' && parts.length === 4) {
          const body = await parseJsonBody();
          if (!['source', 'target'].includes(body.side)) throw new AppError('Invalid instance side.', { code: 'VALIDATION_ERROR', status: 400 });
          if (!['activate', 'deactivate'].includes(body.action)) throw new AppError('Invalid activation action.', { code: 'VALIDATION_ERROR', status: 400 });
          const connection = sessions.requireConnection(session, body.side);
          const artifactId = decodeURIComponent(parts[2]);
          const integration = {
            id: artifactId,
            code: typeof body.integration?.code === 'string' ? body.integration.code : '',
            version: typeof body.integration?.version === 'string' ? body.integration.version : '',
            name: typeof body.integration?.name === 'string' ? body.integration.name : ''
          };
          const result = await clientFactory(connection).setIntegrationActivation(integration, body.action);
          await auditLog.record({
            actorId: session.auditId,
            action: 'activation',
            side: body.side,
            artifactType: 'integration',
            artifactId,
            status: 'succeeded',
            message: body.action === 'activate' ? 'Activated successfully.' : 'Deactivated successfully.',
            host: new URL(connection.baseUrl).hostname
          });
          return sendJson(200, result);
        }

        if (req.method === 'POST' && parts[1] === 'connections' && parts[3] === 'state' && parts.length === 4) {
          const body = await parseJsonBody();
          if (!['source', 'target'].includes(body.side)) throw new AppError('Invalid instance side.', { code: 'VALIDATION_ERROR', status: 400 });
          const connection = sessions.requireConnection(session, body.side);
          const result = await clientFactory(connection).testConnection(decodeURIComponent(parts[2]));
          await auditLog.record({
            actorId: session.auditId,
            action: 'connection_state_check',
            side: body.side,
            artifactType: 'connection',
            artifactId: decodeURIComponent(parts[2]),
            status: 'succeeded',
            message: 'Connection state check succeeded.',
            host: new URL(connection.baseUrl).hostname
          });
          return sendJson(200, result);
        }

        if (req.method === 'POST' && parts[1] === 'projects' && parts[3] === 'connections' && parts[5] === 'state' && parts.length === 6) {
          const body = await parseJsonBody();
          if (!['source', 'target'].includes(body.side)) throw new AppError('Invalid instance side.', { code: 'VALIDATION_ERROR', status: 400 });
          const connection = sessions.requireConnection(session, body.side);
          const projectId = decodeURIComponent(parts[2]);
          const connectionId = decodeURIComponent(parts[4]);
          const result = await clientFactory(connection).testProjectConnection(projectId, connectionId);
          await auditLog.record({
            actorId: session.auditId,
            action: 'project_connection_state_check',
            side: body.side,
            artifactType: 'connection',
            artifactId: `${projectId}/${connectionId}`,
            status: 'succeeded',
            message: 'Project connection state check succeeded.',
            host: new URL(connection.baseUrl).hostname
          });
          return sendJson(200, result);
        }

        if (parts[1] === 'sync-schedules') {
          let ownerToken = readCookie(req.headers.cookie, 'oic_schedule_owner');
          if (!/^[a-f0-9]{64}$/.test(ownerToken || '')) ownerToken = crypto.randomBytes(32).toString('hex');
          const ownerCookie = `oic_schedule_owner=${ownerToken}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000${config.production ? '; Secure' : ''}`;
          res.setHeader('Set-Cookie', sessionCookie ? [sessionCookie, ownerCookie] : ownerCookie);
          const owner = crypto.createHash('sha256').update(ownerToken).digest('hex');
          if (req.method === 'GET' && parts.length === 2) return sendJson(200, { items: syncScheduler.list(owner) });
          if (req.method === 'POST' && parts.length === 2) {
            const body = await parseJsonBody();
            const plan = syncService.reviewedPlan({ sessionId: session.id, planId: body.planId,
              sourceConnection: sessions.requireConnection(session, 'source'), targetConnection: sessions.requireConnection(session, 'target') });
            return sendJson(201, await syncScheduler.save({ owner, plan, name: body.name, schedule: body.schedule, acknowledged: body.acknowledged }));
          }
          if (req.method === 'PATCH' && parts.length === 3) return sendJson(200, await syncScheduler.update(parts[2], owner, await parseJsonBody()));
          if (req.method === 'DELETE' && parts.length === 3) { await syncScheduler.remove(parts[2], owner); return sendJson(204, null); }
          if (req.method === 'POST' && parts.length === 4 && parts[3] === 'run') return sendJson(202, await syncScheduler.launch(parts[2], owner));
        }

        if (req.method === 'POST' && ['/api/synchronizations/preview', '/api/synchronizations'].includes(requestUrl.pathname)) {
          const body = await parseJsonBody();
          const options = {
            sessionId: session.id, actorId: session.auditId,
            sourceConnection: sessions.requireConnection(session, 'source'),
            targetConnection: sessions.requireConnection(session, 'target')
          };
          if (requestUrl.pathname.endsWith('/preview')) {
            return sendJson(200, await syncService.preview({ ...options, scope: body.scope }));
          }
          return sendJson(202, syncService.start({ ...options, planId: body.planId }));
        }

        if (req.method === 'GET' && parts[1] === 'synchronizations' && parts.length === 3) {
          return sendJson(200, syncService.get(parts[2], session.id));
        }

        if (req.method === 'POST' && requestUrl.pathname === '/api/transfers/conflicts') {
          const body = await parseJsonBody();
          if (!['source', 'target'].includes(body.from)) throw new AppError('Invalid transfer direction.', { code: 'VALIDATION_ERROR', status: 400 });
          const to = body.from === 'source' ? 'target' : 'source';
          sessions.requireConnection(session, body.from);
          const target = sessions.requireConnection(session, to);
          return sendJson(200, { conflicts: await transferService.conflicts(target, validateArtifacts(body.items)) });
        }

        if (req.method === 'POST' && requestUrl.pathname === '/api/transfers') {
          const body = await parseJsonBody();
          if (!['source', 'target'].includes(body.from)) throw new AppError('Invalid transfer direction.', { code: 'VALIDATION_ERROR', status: 400 });
          const to = body.from === 'source' ? 'target' : 'source';
          const job = transferService.start({
            sessionId: session.id, actorId: session.auditId, sourceConnection: sessions.requireConnection(session, body.from),
            targetConnection: sessions.requireConnection(session, to), sourceSide: body.from,
            items: body.items, resolutions: body.resolutions || {}
          });
          return sendJson(202, job);
        }

        if (req.method === 'GET' && parts[1] === 'transfers' && parts.length === 3) {
          return sendJson(200, transferService.get(parts[2], session.id));
        }

        if (req.method === 'POST' && requestUrl.pathname === '/api/deletions') {
          const body = await parseJsonBody();
          if (!['source', 'target'].includes(body.side)) throw new AppError('Invalid instance side.', { code: 'VALIDATION_ERROR', status: 400 });
          return sendJson(202, deletionService.start({
            sessionId: session.id, actorId: session.auditId,
            connection: sessions.requireConnection(session, body.side), side: body.side,
            items: body.items
          }));
        }

        if (req.method === 'GET' && parts[1] === 'deletions' && parts.length === 3) {
          return sendJson(200, deletionService.get(parts[2], session.id));
        }

        if (req.method === 'GET' && requestUrl.pathname === '/api/audit') {
          const requestedLimit = Number(requestUrl.searchParams.get('limit') || 100);
          const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 100;
          const items = auditLog.list(500).filter(item => item.actorId === session.auditId).slice(0, limit).map(({ actorId, ...item }) => item);
          return sendJson(200, { items });
        }
        throw new AppError('API route not found.', { code: 'NOT_FOUND', status: 404 });
      }

      if (!['GET', 'HEAD'].includes(req.method)) throw new AppError('Method not allowed.', { code: 'METHOD_NOT_ALLOWED', status: 405 });
      const requested = requestUrl.pathname === '/' ? 'index.html' : requestUrl.pathname.slice(1);
      const filePath = path.resolve(PUBLIC_DIR, requested);
      if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== path.join(PUBLIC_DIR, 'index.html')) throw new AppError('Not found.', { code: 'NOT_FOUND', status: 404 });
      let content;
      try { content = await fs.readFile(filePath); } catch (error) {
        if (error.code === 'ENOENT') throw new AppError('Not found.', { code: 'NOT_FOUND', status: 404 });
        throw error;
      }
      if (path.basename(filePath) === 'index.html') {
        content = injectTemplate(content, {
          '__APP_VERSION__': appMeta?.version || 'unknown',
          '__APP_NAME__': appMeta?.name || 'oic-transfer-console',
          '__APP_DESCRIPTION__': appMeta?.description || '',
          '__APP_NODE__': appMeta?.node || '>=18.17',
          '__APP_YEAR__': appMeta?.year || String(new Date().getUTCFullYear())
        });
      }
      return sendStatic(200, content, {
        'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
        'Content-Length': content.length,
        'Cache-Control': config.production ? 'public, max-age=3600' : 'no-store'
      });
    } catch (error) {
      const status = error instanceof AppError ? error.status : 500;
      if (!(error instanceof AppError)) console.error('Server error:', error?.message || 'unknown');
      if (logger) {
        await logger.error({
          requestId,
          method: req.method,
          path: requestMeta.path || req.url || '',
          statusCode: status,
          durationMs: durationMs(),
          error
        });
      }
      if (!res.headersSent) return sendJson(status, publicError(error));
      await logRequestOnce();
      res.end();
    }
  };
}
