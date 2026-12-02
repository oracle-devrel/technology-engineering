import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export class AuditLog {
  constructor(filePath) { this.filePath = filePath; this.entries = []; }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    try {
      const content = await fs.readFile(this.filePath, 'utf8');
      this.entries = content.trim().split('\n').filter(Boolean).slice(-500).map(line => JSON.parse(line));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  async record(entry) {
    const safe = { id: crypto.randomUUID(), timestamp: new Date().toISOString(), ...entry };
    this.entries.push(safe);
    this.entries = this.entries.slice(-500);
    await fs.appendFile(this.filePath, `${JSON.stringify(safe)}\n`, { encoding: 'utf8', mode: 0o600 });
    return safe;
  }

  list(limit = 100) { return this.entries.slice(-Math.min(Math.max(Number(limit) || 100, 1), 500)).reverse(); }
}
