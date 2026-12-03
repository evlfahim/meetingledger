import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CLI = ['tsx', 'src/cli/main.ts'];
let dir: string;
let db: string;

function run(args: string[]): string {
  return execFileSync('npx', [...CLI, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'ml-cli-'));
  db = join(dir, 'test.db');
});
afterAll(() => { rmSync(dir, { recursive: true, force: true }); });

describe('CLI', () => {
  it('imports a transcript', () => {
    const out = run(['import', 'test/fixtures/sample-transcript.txt', '--db', db, '--title', 'CLI Test']);
    expect(out).toMatch(/Imported "CLI Test"/);
    expect(out).toMatch(/decisions/);
  });

  it('lists meetings', () => {
    const out = run(['list', '--db', db]);
    expect(out).toMatch(/CLI Test/);
  });

  it('exports markdown to stdout', () => {
    const list = run(['list', '--db', db]);
    const id = list.trim().split(/\s+/)[0];
    const out = run(['export', id, '--db', db, '--format', 'markdown']);
    expect(out).toContain('# CLI Test');
    expect(out).toContain('## Decisions');
  });

  it('exports json to a file', () => {
    const list = run(['list', '--db', db]);
    const id = list.trim().split(/\s+/)[0];
    const outFile = join(dir, 'out.json');
    run(['export', id, '--db', db, '--format', 'json', '--out', outFile]);
    const parsed = JSON.parse(readFileSync(outFile, 'utf8'));
    expect(parsed.meeting.title).toBe('CLI Test');
    expect(parsed.decisions.length).toBeGreaterThan(0);
  });
});

describe('CLI import missing file', () => {
  it('prints clean error and exits 1', () => {
    let code = 0; let stderr = '';
    try {
      execFileSync('npx', [...CLI, 'import', 'does-not-exist.txt', '--db', db], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] });
    } catch (e: any) {
      code = e.status; stderr = e.stderr;
    }
    expect(code).toBe(1);
    expect(stderr).toMatch(/file not found: does-not-exist\.txt/);
    expect(stderr).not.toMatch(/at /);
  });
});

describe('CLI multi-import regression', () => {
  it('imports two transcripts into the same DB file without UNIQUE constraint failure', () => {
    const dir2 = mkdtempSync(join(tmpdir(), 'ml-cli-multi-'));
    const db2 = join(dir2, 'multi.db');
    try {
      const out1 = run(['import', 'test/fixtures/sample-transcript.txt', '--db', db2, '--title', 'First']);
      const out2 = run(['import', 'test/fixtures/sample-transcript.txt', '--db', db2, '--title', 'Second']);
      expect(out1).toMatch(/Imported "First"/);
      expect(out2).toMatch(/Imported "Second"/);
      const list = run(['list', '--db', db2]);
      expect(list).toMatch(/First/);
      expect(list).toMatch(/Second/);
    } finally {
      rmSync(dir2, { recursive: true, force: true });
    }
  }, 30000);
});
