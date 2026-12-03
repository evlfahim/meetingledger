import Database from 'better-sqlite3';
import type { Meeting, Utterance, Decision, ActionItem, Task, Ledger, Provenance } from '../model/types.js';

export interface LedgerStoreOptions {
  path?: string; // ':memory:' or file path
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  sourceFile TEXT,
  format TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS utterances (
  id TEXT PRIMARY KEY,
  meetingId TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL,
  startMs INTEGER NOT NULL,
  endMs INTEGER,
  text TEXT NOT NULL,
  "index" INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_utterances_meeting ON utterances(meetingId);
CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY,
  meetingId TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL,
  provenance TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_decisions_meeting ON decisions(meetingId);
CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY,
  meetingId TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  assignee TEXT,
  dueDate TEXT,
  status TEXT NOT NULL,
  provenance TEXT NOT NULL,
  taskId TEXT,
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_actions_meeting ON actions(meetingId);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL,
  assignee TEXT,
  dueDate TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  sourceActionId TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
`;

function parseJson<T>(s: string | null, fallback: T): T {
  if (s === null || s === undefined) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

export class LedgerStore {
  private db: Database.Database;

  constructor(opts: LedgerStoreOptions = {}) {
    this.db = new Database(opts.path ?? ':memory:');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(SCHEMA);
  }

  close(): void { this.db.close(); }

  // ---------- meetings ----------
  insertMeeting(m: Meeting): void {
    this.db.prepare(`INSERT INTO meetings (id,title,date,sourceFile,format,tags,createdAt) VALUES (?,?,?,?,?,?,?)`)
      .run(m.id, m.title, m.date, m.sourceFile ?? null, m.format ?? null, JSON.stringify(m.tags), m.createdAt);
  }

  getMeeting(id: string): Meeting | undefined {
    const row = this.db.prepare(`SELECT * FROM meetings WHERE id = ?`).get(id) as any;
    if (!row) return undefined;
    return {
      id: row.id, title: row.title, date: row.date,
      sourceFile: row.sourceFile ?? undefined, format: row.format ?? undefined,
      tags: parseJson<string[]>(row.tags, []), createdAt: row.createdAt,
    };
  }

  listMeetings(): Meeting[] {
    const rows = this.db.prepare(`SELECT * FROM meetings ORDER BY date DESC, createdAt DESC`).all() as any[];
    return rows.map((row) => ({
      id: row.id, title: row.title, date: row.date,
      sourceFile: row.sourceFile ?? undefined, format: row.format ?? undefined,
      tags: parseJson<string[]>(row.tags, []), createdAt: row.createdAt,
    }));
  }

  deleteMeeting(id: string): void {
    this.db.prepare(`DELETE FROM meetings WHERE id = ?`).run(id);
  }

  // ---------- utterances ----------
  insertUtterance(u: Utterance): void {
    this.db.prepare(`INSERT INTO utterances (id,meetingId,speaker,startMs,endMs,text,"index") VALUES (?,?,?,?,?,?,?)`)
      .run(u.id, u.meetingId, u.speaker, u.startMs, u.endMs ?? null, u.text, u.index);
  }

  listUtterances(meetingId: string): Utterance[] {
    const rows = this.db.prepare(`SELECT * FROM utterances WHERE meetingId = ? ORDER BY "index" ASC`).all(meetingId) as any[];
    return rows.map((r) => ({
      id: r.id, meetingId: r.meetingId, speaker: r.speaker, startMs: r.startMs,
      endMs: r.endMs ?? undefined, text: r.text, index: r.index,
    }));
  }

  // ---------- decisions ----------
  insertDecision(d: Decision): void {
    this.db.prepare(`INSERT INTO decisions (id,meetingId,type,text,status,provenance,tags,createdAt) VALUES (?,?,?,?,?,?,?,?)`)
      .run(d.id, d.meetingId, d.type, d.text, d.status, JSON.stringify(d.provenance), JSON.stringify(d.tags), d.createdAt);
  }

  listDecisions(filter: { meetingId?: string; tag?: string; status?: string } = {}): Decision[] {
    let sql = `SELECT * FROM decisions WHERE 1=1`;
    const params: any[] = [];
    if (filter.meetingId) { sql += ` AND meetingId = ?`; params.push(filter.meetingId); }
    if (filter.status) { sql += ` AND status = ?`; params.push(filter.status); }
    sql += ` ORDER BY createdAt ASC`;
    const rows = this.db.prepare(sql).all(...params) as any[];
    let out = rows.map((r) => ({
      id: r.id, meetingId: r.meetingId, type: r.type, text: r.text, status: r.status,
      provenance: parseJson<Provenance>(r.provenance, { utteranceId: '', speaker: '', startMs: 0, quote: '' }),
      tags: parseJson<string[]>(r.tags, []), createdAt: r.createdAt,
    }));
    if (filter.tag) out = out.filter((d) => d.tags.includes(filter.tag!));
    return out;
  }

  updateDecisionStatus(id: string, status: Decision['status']): void {
    this.db.prepare(`UPDATE decisions SET status = ? WHERE id = ?`).run(status, id);
  }

  // ---------- actions ----------
  insertAction(a: ActionItem): void {
    this.db.prepare(`INSERT INTO actions (id,meetingId,text,assignee,dueDate,status,provenance,taskId,createdAt) VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(a.id, a.meetingId, a.text, a.assignee ?? null, a.dueDate ?? null, a.status, JSON.stringify(a.provenance), a.taskId ?? null, a.createdAt);
  }

  listActions(filter: { meetingId?: string; assignee?: string; status?: string } = {}): ActionItem[] {
    let sql = `SELECT * FROM actions WHERE 1=1`;
    const params: any[] = [];
    if (filter.meetingId) { sql += ` AND meetingId = ?`; params.push(filter.meetingId); }
    if (filter.assignee) { sql += ` AND assignee = ?`; params.push(filter.assignee); }
    if (filter.status) { sql += ` AND status = ?`; params.push(filter.status); }
    sql += ` ORDER BY createdAt ASC`;
    const rows = this.db.prepare(sql).all(...params) as any[];
    return rows.map((r) => ({
      id: r.id, meetingId: r.meetingId, text: r.text,
      assignee: r.assignee ?? undefined, dueDate: r.dueDate ?? undefined,
      status: r.status,
      provenance: parseJson<Provenance>(r.provenance, { utteranceId: '', speaker: '', startMs: 0, quote: '' }),
      taskId: r.taskId ?? undefined, createdAt: r.createdAt,
    }));
  }

  updateActionStatus(id: string, status: ActionItem['status']): void {
    this.db.prepare(`UPDATE actions SET status = ? WHERE id = ?`).run(status, id);
  }

  // ---------- tasks ----------
  insertTask(t: Task): void {
    this.db.prepare(`INSERT INTO tasks (id,title,description,status,assignee,dueDate,tags,sourceActionId,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(t.id, t.title, t.description ?? null, t.status, t.assignee ?? null, t.dueDate ?? null, JSON.stringify(t.tags), t.sourceActionId ?? null, t.createdAt, t.updatedAt);
  }

  getTask(id: string): Task | undefined {
    const r = this.db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as any;
    if (!r) return undefined;
    return {
      id: r.id, title: r.title, description: r.description ?? undefined, status: r.status,
      assignee: r.assignee ?? undefined, dueDate: r.dueDate ?? undefined,
      tags: parseJson<string[]>(r.tags, []), sourceActionId: r.sourceActionId ?? undefined,
      createdAt: r.createdAt, updatedAt: r.updatedAt,
    };
  }

  listTasks(filter: { status?: string; assignee?: string } = {}): Task[] {
    let sql = `SELECT * FROM tasks WHERE 1=1`;
    const params: any[] = [];
    if (filter.status) { sql += ` AND status = ?`; params.push(filter.status); }
    if (filter.assignee) { sql += ` AND assignee = ?`; params.push(filter.assignee); }
    sql += ` ORDER BY createdAt ASC`;
    const rows = this.db.prepare(sql).all(...params) as any[];
    return rows.map((r) => ({
      id: r.id, title: r.title, description: r.description ?? undefined, status: r.status,
      assignee: r.assignee ?? undefined, dueDate: r.dueDate ?? undefined,
      tags: parseJson<string[]>(r.tags, []), sourceActionId: r.sourceActionId ?? undefined,
      createdAt: r.createdAt, updatedAt: r.updatedAt,
    }));
  }

  updateTask(id: string, patch: Partial<Omit<Task, 'id' | 'createdAt'>>): void {
    const existing = this.getTask(id);
    if (!existing) throw new Error(`task ${id} not found`);
    const next: Task = { ...existing, ...patch, id, createdAt: existing.createdAt, updatedAt: new Date().toISOString() };
    this.db.prepare(`UPDATE tasks SET title=?,description=?,status=?,assignee=?,dueDate=?,tags=?,sourceActionId=?,updatedAt=? WHERE id=?`)
      .run(next.title, next.description ?? null, next.status, next.assignee ?? null, next.dueDate ?? null, JSON.stringify(next.tags), next.sourceActionId ?? null, next.updatedAt, id);
  }

  deleteTask(id: string): void {
    this.db.prepare(`DELETE FROM tasks WHERE id = ?`).run(id);
  }

  // ---------- task linking ----------
  createTaskFromAction(actionId: string, overrides: Partial<Pick<Task, 'title' | 'description' | 'assignee' | 'dueDate' | 'tags'>> = {}): Task {
    const action = this.listActions({}).find((a) => a.id === actionId);
    if (!action) throw new Error(`action ${actionId} not found`);
    const now = new Date().toISOString();
    const task: Task = {
      id: `task-${actionId}`,
      title: overrides.title ?? action.text,
      description: overrides.description ?? action.text,
      status: action.status === 'done' ? 'done' : action.status === 'cancelled' ? 'cancelled' : 'open',
      assignee: overrides.assignee ?? action.assignee,
      dueDate: overrides.dueDate ?? action.dueDate,
      tags: overrides.tags ?? [],
      sourceActionId: actionId,
      createdAt: now,
      updatedAt: now,
    };
    this.insertTask(task);
    this.linkActionToTask(actionId, task.id);
    return task;
  }

  linkActionToTask(actionId: string, taskId: string | null): void {
    this.db.prepare(`UPDATE actions SET taskId = ? WHERE id = ?`).run(taskId, actionId);
    if (taskId) {
      const t = this.getTask(taskId);
      if (t && t.sourceActionId !== actionId) {
        this.db.prepare(`UPDATE tasks SET sourceActionId = ?, updatedAt = ? WHERE id = ?`)
          .run(actionId, new Date().toISOString(), taskId);
      }
    }
  }

  unlinkAction(actionId: string): void {
    const action = this.listActions({}).find((a) => a.id === actionId);
    if (!action) return;
    if (action.taskId) {
      const t = this.getTask(action.taskId);
      if (t && t.sourceActionId === actionId) {
        this.db.prepare(`UPDATE tasks SET sourceActionId = NULL, updatedAt = ? WHERE id = ?`)
          .run(new Date().toISOString(), t.id);
      }
    }
    this.linkActionToTask(actionId, null);
  }

  getTasksForAction(actionId: string): Task[] {
    return this.listTasks().filter((t) => t.sourceActionId === actionId);
  }

  updateTaskStatus(id: string, status: Task['status']): void {
    const t = this.getTask(id);
    if (!t) throw new Error(`task ${id} not found`);
    this.updateTask(id, { status });
    if (t.sourceActionId) {
      const action = this.listActions({}).find((a) => a.id === t.sourceActionId);
      if (action) {
        const mapped: ActionItem['status'] = status === 'done' ? 'done' : status === 'cancelled' ? 'cancelled' : status === 'in_progress' ? 'in_progress' : 'open';
        this.updateActionStatus(action.id, mapped);
      }
    }
  }

  updateActionStatusAndSync(id: string, status: ActionItem['status']): void {
    this.updateActionStatus(id, status);
    const action = this.listActions({}).find((a) => a.id === id);
    if (action?.taskId) {
      const t = this.getTask(action.taskId);
      if (t) {
        const mapped: Task['status'] = status === 'done' ? 'done' : status === 'cancelled' ? 'cancelled' : status === 'in_progress' ? 'in_progress' : 'open';
        this.updateTask(t.id, { status: mapped });
      }
    }
  }

  // ---------- ledger ----------
  insertLedger(l: Ledger): void {
    const tx = this.db.transaction(() => {
      this.insertMeeting(l.meeting);
      for (const u of l.utterances) this.insertUtterance(u);
      for (const d of l.decisions) this.insertDecision(d);
      for (const a of l.actionItems) this.insertAction(a);
      for (const t of l.tasks) this.insertTask(t);
    });
    tx();
  }

  getLedger(meetingId: string): Ledger | undefined {
    const meeting = this.getMeeting(meetingId);
    if (!meeting) return undefined;
    return {
      meeting,
      utterances: this.listUtterances(meetingId),
      decisions: this.listDecisions({ meetingId }),
      actionItems: this.listActions({ meetingId }),
      tasks: this.listTasks().filter((t) => l_taskMatches(t, meetingId, this.listActions({ meetingId }))),
    };
  }
}

function l_taskMatches(t: Task, meetingId: string, actions: ActionItem[]): boolean {
  if (t.sourceActionId && actions.some((a) => a.id === t.sourceActionId)) return true;
  // tasks with no source action are global; only include if linked via action
  return false;
}
