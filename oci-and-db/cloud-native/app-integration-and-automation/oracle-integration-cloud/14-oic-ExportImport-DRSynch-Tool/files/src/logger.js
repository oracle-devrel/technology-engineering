import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'secret',
  'clientsecret',
  'token',
  'accesstoken',
  'refreshtoken'
]);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function redact(value, key = '') {
  if (Array.isArray(value)) return value.map(item => redact(item));
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([entryKey, entryValue]) => [
      entryKey,
      SENSITIVE_KEYS.has(entryKey.toLowerCase()) ? '[REDACTED]' : redact(entryValue, entryKey)
    ]));
  }
  if (typeof value === 'string' && SENSITIVE_KEYS.has(key.toLowerCase())) return '[REDACTED]';
  return value;
}

function sanitizeHeaders(headers = {}) {
  return Object.fromEntries(Object.entries(headers).map(([key, value]) => [
    key,
    SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : value
  ]));
}

function summarizeBody(body, contentType = '') {
  if (body === undefined) return undefined;
  if (body === null) return null;
  if (Buffer.isBuffer(body)) return { kind: 'buffer', bytes: body.length };
  if (typeof body === 'string') {
    if (contentType.includes('application/json')) {
      try { return redact(JSON.parse(body)); } catch {}
    }
    return { kind: 'text', bytes: Buffer.byteLength(body), preview: body.slice(0, 200) };
  }
  return redact(body);
}

export class Logger {
  constructor(filePath) {
    this.filePath = filePath;
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
  }

  async write(entry) {
    const record = { id: crypto.randomUUID(), timestamp: new Date().toISOString(), ...entry };
    await fs.appendFile(this.filePath, `${JSON.stringify(record)}\n`, { encoding: 'utf8', mode: 0o600 });
    return record;
  }

  async request({ requestId, method, path: requestPath, query, headers, body, remoteAddress }) {
    return this.write({
      tag: 'REQUEST',
      requestId,
      method,
      path: requestPath,
      query,
      remoteAddress,
      headers: sanitizeHeaders(headers),
      body: summarizeBody(body, String(headers?.['content-type'] || headers?.['Content-Type'] || ''))
    });
  }

  async response({ requestId, method, path: requestPath, statusCode, durationMs, headers, body }) {
    return this.write({
      tag: 'RESPONSE',
      requestId,
      method,
      path: requestPath,
      statusCode,
      durationMs,
      headers: sanitizeHeaders(headers),
      body: summarizeBody(body, String(headers?.['Content-Type'] || headers?.['content-type'] || ''))
    });
  }

  async error({ requestId, method, path: requestPath, statusCode, error, durationMs }) {
    return this.write({
      tag: 'ERROR',
      requestId,
      method,
      path: requestPath,
      statusCode,
      durationMs,
      error: {
        name: error?.name || 'Error',
        code: error?.code || 'UNKNOWN',
        message: error?.message || 'Unknown error',
        stack: typeof error?.stack === 'string' ? error.stack : undefined
      }
    });
  }
}

export const loggerInternals = { redact, sanitizeHeaders, summarizeBody };
