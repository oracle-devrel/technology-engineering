import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { SyncScheduler, nextRun, validateSchedule } from '../src/sync-scheduler.js';
import { SyncService } from '../src/sync-service.js';

async function harness(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'oic-schedules-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  let now = Date.parse('2026-11-20T12:30:00Z');
  const config = { syncJobsPath: path.join(directory, 'jobs.json'), production: false, allowedHosts: new Set() };
  const imports = [];
  const syncService = new SyncService({ clientFactory: connection => ({
    list: async type => connection.baseUrl.includes('primary') && type === 'integration' ? [{ id: 'FLOW|01', name: 'Flow', type: 'integration' }] : [],
    exportArtifact: async () => Buffer.from('archive'),
    importArtifact: async artifact => imports.push(artifact.id)
  }), auditLog: { record: async () => {} } });
  const scheduler = new SyncScheduler({ config, syncService, now: () => now });
  await scheduler.init();
  t.after(() => scheduler.stop());
  const plan = { scope: 'integration',
    sourceConnection: { baseUrl: 'https://primary.example.com', authType: 'bearer', secret: 'primary-secret', label: 'Primary' },
    targetConnection: { baseUrl: 'https://dr.example.com', authType: 'bearer', secret: 'dr-secret', label: 'DR' }
  };
  const save = (extra = {}) => scheduler.save({ owner: 'owner', plan, name: 'DR refresh', schedule: { frequency: 'hourly' }, acknowledged: true, ...extra });
  return { scheduler, config, syncService, imports, save, plan, advance: milliseconds => { now += milliseconds; } };
}

async function settle(scheduler) { await Promise.all([...scheduler.active]); }

test('UTC schedule calculation covers exact boundaries, weekends, month changes and manual mode', () => {
  assert.equal(nextRun(validateSchedule({ frequency: 'manual' })), null);
  assert.equal(nextRun(validateSchedule({ frequency: 'hourly' }), Date.parse('2026-12-31T23:59:00Z')), '2027-01-01T00:00:00.000Z');
  assert.equal(nextRun(validateSchedule({ frequency: 'daily', time: '12:30' }), Date.parse('2026-11-20T12:30:00Z')), '2026-11-21T12:30:00.000Z');
  assert.equal(nextRun(validateSchedule({ frequency: 'weekly', time: '09:00', day: 1 }), Date.parse('2026-11-20T12:30:00Z')), '2026-11-23T09:00:00.000Z');
  assert.throws(() => validateSchedule({ frequency: 'cron' }));
  assert.throws(() => validateSchedule({ frequency: 'daily', time: '25:00' }));
  assert.throws(() => validateSchedule({ frequency: 'weekly', day: 7 }));
});

test('saved jobs survive restart, credentials are encrypted and API responses omit secrets', async t => {
  const h = await harness(t);
  const job = await h.save();
  const raw = await fs.readFile(h.config.syncJobsPath, 'utf8');
  assert.ok(!raw.includes('primary-secret'));
  assert.ok(!raw.includes('dr-secret'));
  assert.ok(!JSON.stringify(job).includes('connections'));
  assert.ok(!JSON.stringify(job).includes('owner'));
  assert.equal((await fs.stat(h.config.syncJobsPath)).mode & 0o777, 0o600);
  const restored = new SyncScheduler({ config: h.config, syncService: h.syncService });
  await restored.init();
  assert.equal(restored.list('owner')[0].id, job.id);
  assert.equal(restored.decrypt(restored.records[0].connections).source.secret, 'primary-secret');
  assert.deepEqual(restored.list('someone-else'), []);
  await assert.rejects(restored.remove(job.id, 'someone-else'), { status: 404 });
});

test('due schedules execute with stored connections, persist results and avoid duplicate runs', async t => {
  const h = await harness(t);
  const job = await h.save();
  await h.scheduler.tick(); assert.equal(h.imports.length, 0);
  h.advance(30 * 60_000);
  await h.scheduler.tick();
  await h.scheduler.tick();
  await settle(h.scheduler);
  const saved = h.scheduler.list('owner')[0];
  assert.equal(saved.id, job.id);
  assert.equal(saved.runs.length, 1);
  assert.equal(saved.runs[0].status, 'completed');
  assert.deepEqual(h.imports, ['FLOW|01']);
  assert.equal(saved.nextRunAt, '2026-11-20T14:00:00.000Z');
  const restored = new SyncScheduler({ config: h.config, syncService: h.syncService });
  await restored.init();
  assert.equal(restored.list('owner')[0].runs[0].status, 'completed');
});

test('pause, resume, schedule editing and manual runs work without browser connections', async t => {
  const h = await harness(t); const job = await h.save();
  await h.scheduler.update(job.id, 'owner', { enabled: false });
  h.advance(3_600_000); await h.scheduler.tick();
  assert.equal(h.imports.length, 0);
  await h.scheduler.update(job.id, 'owner', { enabled: true, schedule: { frequency: 'daily', time: '18:00' } });
  assert.equal(h.scheduler.list('owner')[0].nextRunAt, '2026-11-20T18:00:00.000Z');
  await h.scheduler.launch(job.id, 'owner');
  await assert.rejects(h.scheduler.launch(job.id, 'owner'), { status: 409 });
  await assert.rejects(h.scheduler.remove(job.id, 'owner'), { status: 409 });
  await settle(h.scheduler);
  await h.scheduler.remove(job.id, 'owner');
  assert.equal(h.scheduler.list('owner').length, 0);
});

test('restart recovery marks interrupted runs and pauses the schedule', async t => {
  const h = await harness(t); const job = await h.save();
  await h.scheduler.change(records => { records[0].running = { id: 'interrupted', startedAt: '2026-11-20T12:00:00Z' }; });
  const restored = new SyncScheduler({ config: h.config, syncService: h.syncService });
  await restored.init();
  const saved = restored.list('owner')[0];
  assert.equal(saved.id, job.id); assert.equal(saved.enabled, false);
  assert.equal(saved.nextRunAt, null); assert.equal(saved.running, null);
  assert.equal(saved.runs[0].status, 'interrupted');
});

test('saving requires explicit consent and invalid updates leave stored jobs unchanged', async t => {
  const h = await harness(t);
  await assert.rejects(h.save({ acknowledged: false }), { status: 400 });
  await assert.rejects(h.save({ name: '' }), { status: 400 });
  const job = await h.save();
  await assert.rejects(h.scheduler.update(job.id, 'owner', { schedule: { frequency: 'daily' }, enabled: 'yes' }));
  assert.equal(h.scheduler.list('owner')[0].schedule.frequency, 'hourly');
});

test('changed host allowlist blocks saved credentials before making OIC calls', async t => {
  const h = await harness(t); const job = await h.save();
  h.config.allowedHosts = new Set(['different.example.com']);
  await h.scheduler.launch(job.id, 'owner'); await settle(h.scheduler);
  assert.equal(h.imports.length, 0);
  assert.equal(h.scheduler.list('owner')[0].runs[0].status, 'failed');
  assert.ok(!JSON.stringify(h.scheduler.list('owner')).includes('primary-secret'));
});

test('wrong encryption keys fail startup without replacing the saved store', async t => {
  const h = await harness(t); await h.save();
  const before = await fs.readFile(h.config.syncJobsPath, 'utf8');
  const restored = new SyncScheduler({ config: { ...h.config, syncEncryptionKey: '01'.repeat(32) }, syncService: h.syncService });
  await assert.rejects(restored.init());
  assert.equal(await fs.readFile(h.config.syncJobsPath, 'utf8'), before);
});

test('concurrent saves preserve both records', async t => {
  const h = await harness(t);
  await Promise.all([h.save({ name: 'First' }), h.save({ name: 'Second' })]);
  assert.deepEqual(h.scheduler.list('owner').map(item => item.name), ['First', 'Second']);
});

test('manual-only jobs do not run on ticks, and empty scopes record a successful no-op', async t => {
  const h = await harness(t);
  const job = await h.save({ schedule: { frequency: 'manual' } });
  h.advance(86_400_000); await h.scheduler.tick();
  assert.equal(h.imports.length, 0);
  h.syncService.clientFactory = () => ({ list: async () => [] });
  await h.scheduler.launch(job.id, 'owner'); await settle(h.scheduler);
  const saved = h.scheduler.list('owner')[0];
  assert.equal(saved.runs[0].status, 'completed');
  assert.equal(saved.runs[0].total, 0);
  assert.equal(saved.nextRunAt, null);
});

test('timezone validation defaults to UTC and rejects invalid zones', () => {
  assert.equal(validateSchedule({ frequency: 'daily' }).timeZone, 'UTC');
  assert.equal(validateSchedule({ frequency: 'daily', timeZone: 'America/New_York' }).timeZone, 'America/New_York');
  for (const timeZone of ['Not/A_Zone', '', '+05:30', {}, 42]) {
    assert.throws(() => validateSchedule({ frequency: 'daily', timeZone }), { status: 400 });
  }
});

test('hourly schedules follow local hour boundaries with fractional offsets', () => {
  const now = Date.parse('2026-11-20T12:10:00Z');
  assert.equal(nextRun({ frequency: 'hourly', timeZone: 'Asia/Kolkata' }, now), '2026-11-20T12:30:00.000Z');
  assert.equal(nextRun({ frequency: 'hourly', timeZone: 'Asia/Kathmandu' }, now), '2026-11-20T12:15:00.000Z');
});

test('daily and weekly schedules use the local date and weekday', () => {
  assert.equal(nextRun({ frequency: 'daily', time: '09:00', timeZone: 'Asia/Kolkata' }, Date.parse('2026-11-20T00:00:00Z')), '2026-11-20T03:30:00.000Z');
  assert.equal(nextRun({ frequency: 'weekly', time: '00:30', day: 1, timeZone: 'Asia/Kolkata' }, Date.parse('2026-11-22T12:00:00Z')), '2026-11-22T19:00:00.000Z');
});

test('nonexistent spring-forward times are skipped for daily and weekly schedules', () => {
  const now = Date.parse('2026-03-08T06:59:00Z');
  assert.equal(nextRun({ frequency: 'daily', time: '02:30', timeZone: 'America/New_York' }, now), '2026-03-09T06:30:00.000Z');
  assert.equal(nextRun({ frequency: 'weekly', time: '02:30', day: 0, timeZone: 'America/New_York' }, now), '2026-03-15T06:30:00.000Z');
});

test('daily schedules use only the first repeated time while hourly schedules include both hours', () => {
  const schedule = { frequency: 'daily', time: '01:30', timeZone: 'America/New_York' };
  assert.equal(nextRun(schedule, Date.parse('2026-11-01T04:00:00Z')), '2026-11-01T05:30:00.000Z');
  assert.equal(nextRun(schedule, Date.parse('2026-11-01T05:31:00Z')), '2026-11-02T06:30:00.000Z');
  assert.equal(nextRun({ frequency: 'hourly', timeZone: 'America/New_York' }, Date.parse('2026-11-01T05:01:00Z')), '2026-11-01T06:00:00.000Z');
});

test('run history retains its timezone when the schedule changes during a run and after restart', async t => {
  const h = await harness(t);
  const job = await h.save({ schedule: { frequency: 'hourly', timeZone: 'America/New_York' } });
  await h.scheduler.launch(job.id, 'owner');
  assert.equal(h.scheduler.list('owner')[0].running.timeZone, 'America/New_York');
  await h.scheduler.update(job.id, 'owner', { schedule: { frequency: 'daily', time: '09:00', timeZone: 'Asia/Tokyo' } });
  await settle(h.scheduler);
  const restored = new SyncScheduler({ config: h.config, syncService: h.syncService });
  await restored.init();
  const saved = restored.list('owner')[0];
  assert.equal(saved.schedule.timeZone, 'Asia/Tokyo');
  assert.equal(saved.runs[0].timeZone, 'America/New_York');
});

test('legacy schedules and historical runs migrate to UTC without changing the next run', async t => {
  const h = await harness(t); await h.save();
  const next = h.scheduler.list('owner')[0].nextRunAt;
  await h.scheduler.change(records => {
    delete records[0].schedule.timeZone;
    records[0].runs = [{ id: 'legacy', status: 'completed', startedAt: '2026-11-19T12:00:00Z' }];
    records[0].running = { id: 'legacy-interrupted', startedAt: '2026-11-20T12:00:00Z', timeZone: 'Asia/Tokyo' };
  });
  const restored = new SyncScheduler({ config: h.config, syncService: h.syncService });
  await restored.init();
  const saved = restored.list('owner')[0];
  assert.equal(saved.schedule.timeZone, 'UTC');
  assert.equal(saved.runs[0].timeZone, 'Asia/Tokyo');
  assert.equal(saved.runs[1].timeZone, 'UTC');
  // Normal migration leaves nextRunAt intact; interrupted runs are still paused.
  assert.equal(saved.nextRunAt, null);
  await restored.change(records => { records[0].nextRunAt = next; delete records[0].schedule.timeZone; });
  const again = new SyncScheduler({ config: h.config, syncService: h.syncService });
  await again.init();
  assert.equal(again.list('owner')[0].nextRunAt, next);
});
