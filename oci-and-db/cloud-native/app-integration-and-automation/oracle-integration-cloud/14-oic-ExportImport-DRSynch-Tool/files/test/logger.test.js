import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Logger, loggerInternals } from '../src/logger.js';

test('logger internals redact sensitive headers and body fields', () => {
  assert.deepEqual(loggerInternals.sanitizeHeaders({
    authorization: 'Bearer token',
    cookie: 'session=abc',
    host: 'localhost'
  }), {
    authorization: '[REDACTED]',
    cookie: '[REDACTED]',
    host: 'localhost'
  });

  assert.deepEqual(loggerInternals.summarizeBody({
    username: 'demo',
    password: 'secret',
    nested: { clientSecret: 'top-secret', value: 'ok' }
  }), {
    username: 'demo',
    password: '[REDACTED]',
    nested: { clientSecret: '[REDACTED]', value: 'ok' }
  });
});

test('logger writes tagged request, response, and error entries to file', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oicutil-logger-'));
  const filePath = path.join(dir, 'server.log.jsonl');
  const logger = new Logger(filePath);
  await logger.init();

  await logger.request({
    requestId: 'req-1',
    method: 'POST',
    path: '/api/connections/source',
    query: '',
    remoteAddress: '127.0.0.1',
    headers: { host: 'localhost', 'content-type': 'application/json', authorization: 'Bearer 123' },
    body: { username: 'demo', password: 'secret' }
  });
  await logger.response({
    requestId: 'req-1',
    method: 'POST',
    path: '/api/connections/source',
    statusCode: 200,
    durationMs: 12.4,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': 'oic_session=abc' },
    body: { connected: true, token: 'server-token' }
  });
  await logger.error({
    requestId: 'req-1',
    method: 'POST',
    path: '/api/connections/source',
    statusCode: 500,
    durationMs: 13.2,
    error: Object.assign(new Error('boom'), { code: 'EXPLODED' })
  });

  const lines = (await fs.readFile(filePath, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.equal(lines.length, 3);
  assert.equal(lines[0].tag, 'REQUEST');
  assert.equal(lines[0].headers.authorization, '[REDACTED]');
  assert.equal(lines[0].body.password, '[REDACTED]');
  assert.equal(lines[1].tag, 'RESPONSE');
  assert.equal(lines[1].headers['Set-Cookie'], '[REDACTED]');
  assert.equal(lines[1].body.token, '[REDACTED]');
  assert.equal(lines[2].tag, 'ERROR');
  assert.equal(lines[2].error.code, 'EXPLODED');
  assert.match(lines[2].error.stack, /boom/);
});
