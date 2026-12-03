import { describe, it, expect, beforeEach } from 'vitest';
import { LedgerStore } from '../src/core/storage';
import type { Ledger } from '../src/core/model';

const sample: Ledger = {
  meeting: { id: 'm1', title: 'Standup', date: '2026-12-01', tags: ['team'], createdAt: '2026-12-01T09:00:00.000Z' },
  utterances: [
    { id: 'u1', meetingId: 'm1', speaker: 'Alice', startMs: 0, text: 'We decided to ship Friday', index: 0 },
    { id: 'u2', meetingId: 'm1', speaker: 'Bob', startMs: 5000, text: 'I will send the report', index: 1 },
  ],
  decisions: [
    { id: 'd1', meetingId: 'm1', type: 'decision', text: 'Ship Friday', status: 'confirmed', provenance: { utteranceId: 'u1', speaker: 'Alice', startMs: 0, quote: 'We decided to ship Friday' }, tags: ['release'], createdAt: '2026-12-01T09:01:00.000Z' },
  ],
  actionItems: [
    { id: 'a1', meetingId: 'm1', text: 'Send report', assignee: 'Bob', status: 'open', provenance: { utteranceId: 'u2', speaker: 'Bob', startMs: 5000, quote: 'I will send the report' }, createdAt: '2026-12-01T09:02:00.000Z' },
  ],
  tasks: [
    { id: 't1', title: 'Send report', status: 'open', assignee: 'Bob', tags: [], sourceActionId: 'a1', createdAt: '2026-12-01T09:03:00.000Z', updatedAt: '2026-12-01T09:03:00.000Z' },
  ],
};

describe('LedgerStore', () => {
  let store: LedgerStore;
  beforeEach(() => { store = new LedgerStore({ path: ':memory:' }); });

  it('round-trips a ledger', () => {
    store.insertLedger(sample);
    const l = store.getLedger('m1')!;
    expect(l.meeting.title).toBe('Standup');
    expect(l.utterances).toHaveLength(2);
    expect(l.decisions).toHaveLength(1);
    expect(l.decisions[0].provenance.quote).toContain('ship Friday');
    expect(l.actionItems).toHaveLength(1);
    expect(l.tasks).toHaveLength(1);
    expect(l.tasks[0].sourceActionId).toBe('a1');
  });

  it('lists meetings and filters decisions/actions/tasks', () => {
    store.insertLedger(sample);
    expect(store.listMeetings()).toHaveLength(1);
    expect(store.listDecisions({ meetingId: 'm1', status: 'confirmed' })).toHaveLength(1);
    expect(store.listDecisions({ tag: 'release' })).toHaveLength(1);
    expect(store.listActions({ assignee: 'Bob' })).toHaveLength(1);
    expect(store.listTasks({ assignee: 'Bob' })).toHaveLength(1);
  });

  it('updates decision status and action status', () => {
    store.insertLedger(sample);
    store.updateDecisionStatus('d1', 'superseded');
    store.updateActionStatus('a1', 'done');
    expect(store.listDecisions({ meetingId: 'm1' })[0].status).toBe('superseded');
    expect(store.listActions({ meetingId: 'm1' })[0].status).toBe('done');
  });

  it('links action to task and updates task', () => {
    store.insertLedger(sample);
    store.linkActionToTask('a1', 't1');
    expect(store.listActions({ meetingId: 'm1' })[0].taskId).toBe('t1');
    store.updateTask('t1', { status: 'done' });
    const t = store.getTask('t1')!;
    expect(t.status).toBe('done');
    expect(t.updatedAt >= t.createdAt).toBe(true);
  });

  it('deletes a meeting and cascades', () => {
    store.insertLedger(sample);
    store.deleteMeeting('m1');
    expect(store.getLedger('m1')).toBeUndefined();
    expect(store.listUtterances('m1')).toHaveLength(0);
    expect(store.listDecisions({ meetingId: 'm1' })).toHaveLength(0);
  });
});
