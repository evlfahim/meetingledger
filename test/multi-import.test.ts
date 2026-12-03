import { describe, it, expect } from 'vitest';
import { parseTranscript, toUtterances, extract, LedgerStore } from '../src/core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('multi-import into one DB', () => {
  it('imports two transcripts without UNIQUE constraint failures', () => {
    const store = new LedgerStore({ path: ':memory:' });
    const fixture = readFileSync(join(__dirname, 'fixtures', 'sample-transcript.txt'), 'utf8');
    for (const [i, mid] of ['m-a', 'm-b'].entries()) {
      const parsed = parseTranscript(fixture, `sample-${i}.txt`);
      const utterances = toUtterances(parsed, mid);
      const { decisions, actionItems } = extract(utterances, { meetingId: mid });
      store.insertMeeting({ id: mid, title: `M${i}`, date: '2026-12-03', tags: [], createdAt: '2026-12-03T00:00:00.000Z' });
      for (const u of utterances) store.insertUtterance(u);
      for (const d of decisions) store.insertDecision(d);
      for (const a of actionItems) store.insertAction(a);
    }
    expect(store.listUtterances('m-a').length).toBeGreaterThan(0);
    expect(store.listUtterances('m-b').length).toBeGreaterThan(0);
    expect(store.listDecisions({ meetingId: 'm-a' }).length).toBeGreaterThan(0);
    expect(store.listDecisions({ meetingId: 'm-b' }).length).toBeGreaterThan(0);
    const ids = [...store.listUtterances('m-a'), ...store.listUtterances('m-b')].map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    store.close();
  });
});
