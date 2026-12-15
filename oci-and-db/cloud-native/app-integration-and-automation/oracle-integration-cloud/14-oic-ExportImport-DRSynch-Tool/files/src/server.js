import http from 'node:http';
import { createRequire } from 'node:module';
import { createApp } from './app.js';
import { AuditLog } from './audit-log.js';
import { loadConfig } from './config.js';
import { DeletionService } from './deletion-service.js';
import { Logger } from './logger.js';
import { OicClient } from './oic-client.js';
import { SessionStore } from './session-store.js';
import { SyncScheduler } from './sync-scheduler.js';
import { SyncService } from './sync-service.js';
import { TransferService } from './transfer-service.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
const appMeta = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  node: pkg.engines?.node || '>=18.17',
  year: String(new Date().getUTCFullYear())
};

const config = loadConfig();
const sessions = new SessionStore({ ttlMs: config.sessionTtlMs });
const auditLog = new AuditLog(config.auditPath);
const logger = new Logger(config.logPath);
await auditLog.init();
await logger.init();
const clientFactory = connection => new OicClient(connection, config);
const transferService = new TransferService({ clientFactory, auditLog });
const deletionService = new DeletionService({ clientFactory, auditLog });
const syncService = new SyncService({ clientFactory, auditLog });
const syncScheduler = new SyncScheduler({ config, syncService });
await syncScheduler.init();
syncScheduler.start();
const app = createApp({ config, sessions, clientFactory, transferService, deletionService, syncService, syncScheduler, auditLog, logger, appMeta });
const server = http.createServer(app);

server.requestTimeout = 65_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 5_000;
setInterval(() => sessions.sweep(), 60_000).unref();

server.listen(config.port, config.host, () => {
  console.log(`OIC Transfer Console listening on http://${config.host}:${config.port}`);
});

async function shutdown() {
  server.close();
  await syncScheduler.stop();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
