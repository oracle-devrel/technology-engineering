import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { AppError } from './errors.js';
import { validateConnection } from './validation.js';

const invalid = message => new AppError(message, { code: 'VALIDATION_ERROR', status: 400 });
export function validateSchedule(input) {
  if (!input || !['manual', 'hourly', 'daily', 'weekly'].includes(input.frequency)) throw invalid('Choose a valid schedule.');
  const frequency = input.frequency;
  const time = input.time || '00:00';
  const day = input.day ?? 1;
  let timeZone = input.timeZone ?? 'UTC';
  try {
    if (typeof timeZone !== 'string' || !timeZone || /^[+-]/.test(timeZone)) throw new Error();
    timeZone = new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
  } catch { throw invalid('Choose a valid IANA timezone, such as America/New_York.'); }
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw invalid('Schedule time must be HH:MM in the selected timezone.');
  if (!Number.isInteger(day) || day < 0 || day > 6) throw invalid('Choose a valid day of the week.');
  return { frequency, time, day, timeZone };
}

export function nextRun(input, now = Date.now()) {
  const schedule = validateSchedule(input);
  if (schedule.frequency === 'manual') return null;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: schedule.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const wallTime = instant => Object.fromEntries(formatter.formatToParts(instant).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
  const [hour, minute] = schedule.time.split(':').map(Number);
  // Search real instants: nonexistent local times are skipped rather than shifted.
  // Fifteen days covers a weekly occurrence skipped by a daylight-saving jump.
  const start = Math.floor(now / 60_000) * 60_000 + 60_000;
  for (let instant = start; instant <= start + 15 * 86_400_000; instant += 60_000) {
    const local = wallTime(instant);
    if (schedule.frequency === 'hourly') {
      if (local.minute === 0) return new Date(instant).toISOString();
      continue;
    }
    if (local.hour !== hour || local.minute !== minute) continue;
    if (schedule.frequency === 'weekly' && new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay() !== schedule.day) continue;
    // Daily/weekly schedules run once at the FIRST occurrence of a repeated time.
    // Check earlier offsets around the candidate, including large timezone shifts.
    const stamp = value => Date.UTC(value.year, value.month - 1, value.day, value.hour, value.minute);
    const wanted = stamp(local);
    let repeated = false;
    for (let earlier = instant - 26 * 3_600_000; earlier < instant; earlier += 60_000) {
      if (stamp(wallTime(earlier)) === wanted) { repeated = true; break; }
    }
    if (!repeated) return new Date(instant).toISOString();
  }
  throw invalid('Could not calculate the next scheduled run.');
}

const connectionFields = ['baseUrl', 'instanceName', 'authType', 'username', 'secret', 'label', 'tokenUrl', 'clientId', 'clientSecret', 'scope'];
const cleanConnection = connection => Object.fromEntries(connectionFields.filter(field => connection[field] !== undefined).map(field => [field, connection[field]]));

export class SyncScheduler {
  constructor({ config, syncService, now = Date.now }) {
    this.config = config;
    this.syncService = syncService;
    this.now = now;
    this.file = config.syncJobsPath;
    this.records = [];
    this.tail = Promise.resolve();
    this.active = new Set();
    this.stopping = false;
  }

  async init() {
    await fs.mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 });
    if (this.config.syncEncryptionKey) {
      if (!/^[a-fA-F0-9]{64}$/.test(this.config.syncEncryptionKey)) throw new Error('SYNC_ENCRYPTION_KEY must contain 64 hexadecimal characters.');
      this.key = Buffer.from(this.config.syncEncryptionKey, 'hex');
    } else {
      const keyFile = `${this.file}.key`;
      try { this.key = await fs.readFile(keyFile); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        // Do not silently create a new key for an existing encrypted store.
        try { await fs.access(this.file); throw new Error('Saved synchronization encryption key is missing. Restore the original key.'); }
        catch (check) { if (check.code !== 'ENOENT') throw check; }
        this.key = crypto.randomBytes(32);
        await fs.writeFile(keyFile, this.key, { mode: 0o600, flag: 'wx' });
      }
      if (this.key.length !== 32) throw new Error('Invalid saved synchronization encryption key.');
    }
    try {
      const data = JSON.parse(await fs.readFile(this.file, 'utf8'));
      if (data.version !== 1 || !Array.isArray(data.jobs)) throw new Error('Invalid saved synchronization store.');
      this.records = data.jobs;
      for (const record of this.records) this.decrypt(record.connections);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    // Interrupted deployments must be reviewed, never automatically retried on restart.
    await this.change(records => {
      for (const record of records) {
        record.schedule = validateSchedule(record.schedule);
        for (const run of record.runs) run.timeZone ??= 'UTC';
        if (!record.running) continue;
        record.runs.unshift({ id: record.running.id, timeZone: record.running.timeZone || 'UTC', startedAt: record.running.startedAt, finishedAt: new Date(this.now()).toISOString(), status: 'interrupted', error: 'Server stopped during this run. Review DR before resuming the schedule.' });
        record.runs = record.runs.slice(0, 20);
        record.running = null; record.enabled = false; record.nextRunAt = null;
      }
    });
  }

  encrypt(value) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const bytes = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
    return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: bytes.toString('base64') };
  }

  decrypt(value) {
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, Buffer.from(value.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]).toString('utf8'));
  }

  change(fn) {
    const operation = this.tail.then(async () => {
      const records = structuredClone(this.records);
      const result = fn(records);
      const temporary = `${this.file}.${crypto.randomUUID()}.tmp`;
      try {
        await fs.writeFile(temporary, JSON.stringify({ version: 1, jobs: records }), { mode: 0o600 });
        await fs.rename(temporary, this.file);
      } finally { await fs.unlink(temporary).catch(() => {}); }
      this.records = records;
      return result;
    });
    this.tail = operation.catch(() => {});
    return operation;
  }

  owned(records, id, owner) {
    const record = records.find(record => record.id === id && record.owner === owner);
    if (!record) throw new AppError('Saved synchronization was not found.', { code: 'NOT_FOUND', status: 404 });
    return record;
  }

  publicRecord({ owner, connections, ...record }) { return structuredClone(record); }
  list(owner) { return this.records.filter(record => record.owner === owner).map(record => this.publicRecord(record)); }

  async save({ owner, plan, name, schedule, acknowledged }) {
    if (acknowledged !== true) throw invalid('Confirm unattended synchronization and credential storage.');
    if (typeof name !== 'string' || !name.trim() || name.length > 80) throw invalid('Enter a job name of 1–80 characters.');
    schedule = validateSchedule(schedule);
    const summary = connection => ({ label: connection.label, baseUrl: connection.baseUrl, instanceName: connection.instanceName });
    const record = {
      id: crypto.randomUUID(), owner, name: name.trim(), scope: plan.scope, schedule,
      primary: summary(plan.sourceConnection), dr: summary(plan.targetConnection),
      connections: this.encrypt({ source: cleanConnection(plan.sourceConnection), target: cleanConnection(plan.targetConnection) }),
      enabled: schedule.frequency !== 'manual', nextRunAt: nextRun(schedule, this.now()),
      createdAt: new Date(this.now()).toISOString(), running: null, runs: []
    };
    await this.change(records => {
      if (records.filter(item => item.owner === owner).length >= 50) throw invalid('A maximum of 50 saved jobs is supported per browser.');
      records.push(record);
    });
    return this.publicRecord(record);
  }

  async update(id, owner, input) {
    return this.change(records => {
      const record = this.owned(records, id, owner);
      if (input.schedule !== undefined) record.schedule = validateSchedule(input.schedule);
      if (input.enabled !== undefined) {
        if (typeof input.enabled !== 'boolean') throw invalid('Enabled must be true or false.');
        record.enabled = input.enabled;
      }
      record.enabled = record.enabled && record.schedule.frequency !== 'manual';
      record.nextRunAt = record.enabled ? nextRun(record.schedule, this.now()) : null;
      return this.publicRecord(record);
    });
  }

  async remove(id, owner) {
    await this.change(records => {
      const record = this.owned(records, id, owner);
      if (record.running) throw new AppError('Wait for the current run to finish before deleting this job.', { code: 'SYNC_CONFLICT', status: 409 });
      records.splice(records.indexOf(record), 1);
    });
  }

  async launch(id, owner, scheduled = false) {
    if (this.stopping) throw new AppError('Scheduler is stopping.', { status: 503 });
    const record = await this.change(records => {
      const record = this.owned(records, id, owner);
      if (record.running) throw new AppError('This saved job is already running.', { code: 'SYNC_CONFLICT', status: 409 });
      if (scheduled && (!record.enabled || !record.nextRunAt || Date.parse(record.nextRunAt) > this.now())) return null;
      record.running = { id: crypto.randomUUID(), timeZone: record.schedule.timeZone || 'UTC', startedAt: new Date(this.now()).toISOString(), status: 'running' };
      record.nextRunAt = record.enabled ? nextRun(record.schedule, this.now()) : null;
      return structuredClone(record);
    });
    if (!record) return null;
    const work = this.execute(record);
    this.active.add(work);
    work.finally(() => this.active.delete(work)).catch(() => {});
    return this.publicRecord(record);
  }

  async execute(record) {
    let result;
    try {
      const saved = this.decrypt(record.connections);
      const sourceConnection = validateConnection(saved.source, this.config);
      const targetConnection = validateConnection(saved.target, this.config);
      const sessionId = `saved:${record.id}`;
      const options = { sessionId, actorId: record.owner, sourceConnection, targetConnection, scope: record.scope };
      const plan = await this.syncService.preview(options);
      if (!plan.rows.some(row => ['create', 'replace'].includes(row.action))) {
        result = { status: plan.rows.some(row => row.action === 'blocked') ? 'completed_with_errors' : 'completed', total: plan.rows.length, completed: plan.rows.length,
          results: plan.rows.map(row => ({ ...row, status: row.action === 'blocked' ? 'failed' : 'skipped' })) };
        this.syncService.plans.delete(plan.id);
      } else {
        const job = this.syncService.start({ ...options, planId: plan.id });
        do {
          await new Promise(resolve => setTimeout(resolve, 100));
          result = this.syncService.get(job.id, sessionId);
        } while (['queued', 'running'].includes(result.status));
      }
    } catch (error) {
      result = { status: 'failed', error: error instanceof AppError ? error.message : 'Scheduled synchronization failed. Check server configuration and connection credentials.' };
    }
    try {
      await this.change(records => {
        const current = this.owned(records, record.id, record.owner);
        current.runs.unshift({ ...result, id: record.running.id, timeZone: record.running.timeZone || 'UTC', startedAt: record.running.startedAt, finishedAt: new Date(this.now()).toISOString() });
        current.runs = current.runs.slice(0, 20);
        current.running = null;
      });
    } catch {
      // Keep the persisted running marker: restart recovery will pause this job.
      console.error('Could not persist scheduled synchronization results; job remains blocked.');
    }
  }

  async tick() {
    if (this.stopping || this.ticking) return;
    this.ticking = true;
    try {
      for (const record of this.records) if (!record.running && record.enabled && record.nextRunAt && Date.parse(record.nextRunAt) <= this.now()) {
        await this.launch(record.id, record.owner, true);
      }
    } finally { this.ticking = false; }
  }

  start() {
    this.timer = setInterval(() => this.tick().catch(() => console.error('Synchronization scheduler tick failed.')), 15_000);
    this.timer.unref();
    this.tick().catch(() => console.error('Synchronization scheduler startup tick failed.'));
  }
  async stop() { this.stopping = true; clearInterval(this.timer); await Promise.allSettled([...this.active]); await this.tail; }
}
