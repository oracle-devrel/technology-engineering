import crypto from 'node:crypto';
import { AppError } from './errors.js';

export class SessionStore {
  constructor({ ttlMs }) { this.ttlMs = ttlMs; this.sessions = new Map(); }

  create() {
    const id = crypto.randomBytes(32).toString('base64url');
    const auditId = crypto.randomBytes(16).toString('hex');
    this.sessions.set(id, { id, auditId, expiresAt: Date.now() + this.ttlMs, connections: new Map() });
    return this.sessions.get(id);
  }

  get(id) {
    const session = id && this.sessions.get(id);
    if (!session || session.expiresAt < Date.now()) {
      if (id) this.sessions.delete(id);
      return null;
    }
    session.expiresAt = Date.now() + this.ttlMs;
    return session;
  }

  requireConnection(session, side) {
    if (!['source', 'target'].includes(side)) throw new AppError('Invalid instance side.', { code: 'VALIDATION_ERROR', status: 400 });
    const connection = session.connections.get(side);
    if (!connection) throw new AppError(`Connect the ${side} instance first.`, { code: 'NOT_CONNECTED', status: 409 });
    return connection;
  }

  sweep() {
    const now = Date.now();
    for (const [id, session] of this.sessions) if (session.expiresAt < now) this.sessions.delete(id);
  }
}

export function readCookie(header, name) {
  for (const part of String(header || '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return undefined;
}
