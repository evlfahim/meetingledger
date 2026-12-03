import { describe, it, expect } from 'vitest';
import { LedgerStore } from '../src/core/storage';
import { parseTranscript, toUtterances } from '../src/core/parser';
import { extract } from '../src/core/extract';
import { exportMarkdown, exportCsv, exportJson, exportLedger, formatMs } from '../src/core/export';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function buildLedger() {
  const txt = readFileSync(join(__dirname, 'fixtures', 'sample-transcript.txt'), 'utf8');
  const utterances = toUtterances(parseTranscript(txt, 'sample.txt'), 'm1');
  const { decisions, actionItems } = extract(utterances, { meetingId: 'm1' });
  const meeting = { id: 'm1', title: 'Sample', date: '2026-12-03', tags: ['roadmap'], createdAt: '2026-12-03T00:00:00.000Z' };
  return { meeting, utterances, decisions, actionItems, tasks: [] };
}

describe('export', () => {
  it('formatMs renders mm:ss and h:mm:ss', () => {
    expect(formatMs(0)).toBe('00:00');
    expect(formatMs(65000)).toBe('01:05');
    expect(formatMs(3661000)).toBe('1:01:01');
  });

  it('markdown export has frontmatter, decisions, actions, tasks with provenance', () => {
    const md = exportMarkdown(buildLedger());
    expect(md).toContain('title: "Sample"');
    expect(md).toContain('## Decisions');
    expect(md).toContain('## Action Items');
    expect(md).toContain('## Tasks');
    expect(md).toContain('Provenance:');
    expect(md).toContain('> ');
  });

  it('csv export has header and rows with provenance columns', () => {
    const csv = exportCsv(buildLedger());
    const lines = csv.trim().split('\n');
    expect(lines[0]).toContain('kind,id,text,status,speaker,startMs,time,quote');
    expect(lines.length).toBeGreaterThan(1);
    expect(csv).toContain('decision');
    expect(csv).toContain('action');
  });

  it('json export round-trips the ledger', () => {
    const ledger = buildLedger();
    const parsed = JSON.parse(exportJson(ledger));
    expect(parsed.meeting.id).toBe('m1');
    expect(parsed.decisions.length).toBe(ledger.decisions.length);
    expect(parsed.actionItems.length).toBe(ledger.actionItems.length);
  });

  it('exportLedger dispatches by format', () => {
    const ledger = buildLedger();
    expect(exportLedger(ledger, 'markdown')).toContain('# Sample');
    expect(exportLedger(ledger, 'csv')).toContain('kind,id');
    expect(JSON.parse(exportLedger(ledger, 'json')).meeting.id).toBe('m1');
  });

  it('markdown export works from a real store round-trip', () => {
    const store = new LedgerStore({ path: ':memory:' });
    const ledger = buildLedger();
    store.insertLedger(ledger);
    const loaded = store.getLedger('m1')!;
    const md = exportMarkdown(loaded);
    expect(md).toContain('## Decisions');
    store.close();
  });
});
