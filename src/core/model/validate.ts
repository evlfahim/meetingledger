import type { Meeting, Utterance, Decision, ActionItem, Task, Ledger } from './types.js';

export class ValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Validation failed: ${issues.join('; ')}`);
    this.name = 'ValidationError';
  }
}

function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}
function isIsoDateTime(s: string): boolean {
  return !Number.isNaN(Date.parse(s));
}

export function validateMeeting(m: Meeting): string[] {
  const issues: string[] = [];
  if (!m.id) issues.push('meeting.id required');
  if (!m.title) issues.push('meeting.title required');
  if (!isIsoDate(m.date)) issues.push('meeting.date must be YYYY-MM-DD');
  if (!isIsoDateTime(m.createdAt)) issues.push('meeting.createdAt must be ISO datetime');
  if (!Array.isArray(m.tags)) issues.push('meeting.tags must be an array');
  return issues;
}

export function validateUtterance(u: Utterance): string[] {
  const issues: string[] = [];
  if (!u.id) issues.push('utterance.id required');
  if (!u.meetingId) issues.push('utterance.meetingId required');
  if (!u.speaker) issues.push('utterance.speaker required');
  if (typeof u.startMs !== 'number' || u.startMs < 0) issues.push('utterance.startMs must be >= 0');
  if (u.endMs !== undefined && u.endMs < u.startMs) issues.push('utterance.endMs must be >= startMs');
  if (!u.text) issues.push('utterance.text required');
  if (!Number.isInteger(u.index) || u.index < 0) issues.push('utterance.index must be a non-negative integer');
  return issues;
}

export function validateDecision(d: Decision): string[] {
  const issues: string[] = [];
  if (!d.id) issues.push('decision.id required');
  if (!d.meetingId) issues.push('decision.meetingId required');
  if (!d.text) issues.push('decision.text required');
  if (!d.provenance) issues.push('decision.provenance required');
  else {
    if (!d.provenance.utteranceId) issues.push('decision.provenance.utteranceId required');
    if (typeof d.provenance.startMs !== 'number' || d.provenance.startMs < 0) issues.push('decision.provenance.startMs must be >= 0');
    if (!d.provenance.quote) issues.push('decision.provenance.quote required');
    if (!d.provenance.speaker) issues.push('decision.provenance.speaker required');
  }
  if (!isIsoDateTime(d.createdAt)) issues.push('decision.createdAt must be ISO datetime');
  return issues;
}

export function validateActionItem(a: ActionItem): string[] {
  const issues: string[] = [];
  if (!a.id) issues.push('action.id required');
  if (!a.meetingId) issues.push('action.meetingId required');
  if (!a.text) issues.push('action.text required');
  if (a.dueDate !== undefined && !isIsoDate(a.dueDate)) issues.push('action.dueDate must be YYYY-MM-DD');
  if (!a.provenance) issues.push('action.provenance required');
  else {
    if (!a.provenance.utteranceId) issues.push('action.provenance.utteranceId required');
    if (!a.provenance.quote) issues.push('action.provenance.quote required');
  }
  if (!isIsoDateTime(a.createdAt)) issues.push('action.createdAt must be ISO datetime');
  return issues;
}

export function validateTask(t: Task): string[] {
  const issues: string[] = [];
  if (!t.id) issues.push('task.id required');
  if (!t.title) issues.push('task.title required');
  if (t.dueDate !== undefined && !isIsoDate(t.dueDate)) issues.push('task.dueDate must be YYYY-MM-DD');
  if (!isIsoDateTime(t.createdAt)) issues.push('task.createdAt must be ISO datetime');
  if (!isIsoDateTime(t.updatedAt)) issues.push('task.updatedAt must be ISO datetime');
  if (!Array.isArray(t.tags)) issues.push('task.tags must be an array');
  return issues;
}

export function validateLedger(l: Ledger): string[] {
  const issues: string[] = [];
  issues.push(...validateMeeting(l.meeting));
  const utteranceIds = new Set<string>();
  for (const u of l.utterances) {
    issues.push(...validateUtterance(u));
    if (u.meetingId !== l.meeting.id) issues.push(`utterance ${u.id}: meetingId mismatch`);
    if (utteranceIds.has(u.id)) issues.push(`utterance ${u.id}: duplicate id`);
    utteranceIds.add(u.id);
  }
  for (const d of l.decisions) {
    issues.push(...validateDecision(d));
    if (d.meetingId !== l.meeting.id) issues.push(`decision ${d.id}: meetingId mismatch`);
    if (d.provenance && !utteranceIds.has(d.provenance.utteranceId)) issues.push(`decision ${d.id}: provenance utterance ${d.provenance.utteranceId} not in ledger`);
  }
  for (const a of l.actionItems) {
    issues.push(...validateActionItem(a));
    if (a.meetingId !== l.meeting.id) issues.push(`action ${a.id}: meetingId mismatch`);
    if (a.provenance && !utteranceIds.has(a.provenance.utteranceId)) issues.push(`action ${a.id}: provenance utterance ${a.provenance.utteranceId} not in ledger`);
  }
  const taskIds = new Set<string>();
  for (const t of l.tasks) {
    issues.push(...validateTask(t));
    if (taskIds.has(t.id)) issues.push(`task ${t.id}: duplicate id`);
    taskIds.add(t.id);
  }
  for (const a of l.actionItems) {
    if (a.taskId && !taskIds.has(a.taskId)) issues.push(`action ${a.id}: taskId ${a.taskId} not in ledger`);
  }
  for (const t of l.tasks) {
    if (t.sourceActionId && !l.actionItems.some((a) => a.id === t.sourceActionId)) issues.push(`task ${t.id}: sourceActionId ${t.sourceActionId} not in ledger`);
  }
  return issues;
}

export function assertValidLedger(l: Ledger): void {
  const issues = validateLedger(l);
  if (issues.length) throw new ValidationError(issues);
}
