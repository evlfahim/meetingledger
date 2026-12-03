import { describe, it, expect, beforeEach } from 'vitest';
import { LedgerStore } from '../src/core/storage';
import type { ActionItem, Task, Provenance } from '../src/core/model';

const prov: Provenance = { utteranceId: 'u1', speaker: 'Alice', startMs: 1000, quote: 'q' };

function makeAction(id: string, over: Partial<ActionItem> = {}): ActionItem {
  return { id, meetingId: 'm1', text: 'Do thing', status: 'open', provenance: prov, createdAt: '2026-01-01T00:00:00Z', ...over };
}

describe('task linking', () => {
  let store: LedgerStore;
  beforeEach(() => {
    store = new LedgerStore({ path: ':memory:' });
    store.insertMeeting({ id: 'm1', title: 'M', date: '2026-01-01', tags: [], createdAt: '2026-01-01T00:00:00Z' });
    store.insertAction(makeAction('a1', { assignee: 'Alice', dueDate: '2026-02-01' }));
  });

  it('creates a task from an action and links both ways', () => {
    const task = store.createTaskFromAction('a1');
    expect(task.sourceActionId).toBe('a1');
    expect(task.assignee).toBe('Alice');
    expect(task.dueDate).toBe('2026-02-01');
    const action = store.listActions({ meetingId: 'm1' }).find((a) => a.id === 'a1')!;
    expect(action.taskId).toBe(task.id);
    expect(store.getTasksForAction('a1').map((t) => t.id)).toContain(task.id);
  });

  it('round-trips status sync both directions', () => {
    const task = store.createTaskFromAction('a1');
    store.updateTaskStatus(task.id, 'done');
    expect(store.listActions({}).find((a) => a.id === 'a1')!.status).toBe('done');
    store.updateActionStatusAndSync('a1', 'in_progress');
    expect(store.getTask(task.id)!.status).toBe('in_progress');
  });

  it('unlinks action and clears sourceActionId', () => {
    const task = store.createTaskFromAction('a1');
    store.unlinkAction('a1');
    expect(store.listActions({}).find((a) => a.id === 'a1')!.taskId).toBeUndefined();
    expect(store.getTask(task.id)!.sourceActionId).toBeUndefined();
  });

  it('throws when creating task from missing action', () => {
    expect(() => store.createTaskFromAction('nope')).toThrow();
  });
});
