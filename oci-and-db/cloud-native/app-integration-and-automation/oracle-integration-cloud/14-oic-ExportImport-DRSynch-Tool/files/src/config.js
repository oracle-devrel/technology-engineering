import path from 'node:path';

function number(name, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const value = process.env[name] === undefined ? fallback : Number(process.env[name]);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(`${name} is invalid`);
  return value;
}

export function loadConfig() {
  const production = process.env.NODE_ENV === 'production';
  const allowedHosts = new Set((process.env.OIC_ALLOWED_HOSTS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean));
  const oauthAllowedHosts = new Set((process.env.OAUTH_ALLOWED_HOSTS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean));
  if (production && allowedHosts.size === 0) throw new Error('OIC_ALLOWED_HOSTS is required in production');
  return {
    production,
    host: process.env.HOST || '127.0.0.1',
    port: number('PORT', 3000, { max: 65535 }),
    sessionTtlMs: number('SESSION_TTL_MINUTES', 60, { max: 1440 }) * 60_000,
    maxArchiveBytes: number('MAX_ARCHIVE_MB', 250, { max: 2048 }) * 1024 * 1024,
    auditPath: path.resolve(process.env.AUDIT_LOG_PATH || './data/audit.jsonl'),
    syncJobsPath: path.resolve(process.env.SYNC_JOBS_PATH || './data/sync-jobs.json'),
    syncEncryptionKey: process.env.SYNC_ENCRYPTION_KEY || '',
    logPath: path.resolve(process.env.LOG_PATH || './data/server.log.jsonl'),
    allowedHosts,
    oauthAllowedHosts
  };
}
