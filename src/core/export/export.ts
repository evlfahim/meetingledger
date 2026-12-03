import type { Ledger, Decision, ActionItem, Task, Provenance } from '../model/types.js';

export type ExportFormat = 'markdown' | 'csv' | 'json';

export function formatMs(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function yamlEscape(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function quoteBlock(p: Provenance): string {
  return `> ${p.quote.replace(/\n/g, '\n> ')}`;
}

export function exportMarkdown(ledger: Ledger): string {
  const { meeting, decisions, actionItems, tasks } = ledger;
  const lines: string[] = [];
  lines.push('---');
  lines.push(`title: ${yamlEscape(meeting.title)}`);
  lines.push(`date: ${meeting.date}`);
  lines.push(`meeting-id: ${meeting.id}`);
  if (meeting.tags.length) lines.push(`tags: [${meeting.tags.map((t) => yamlEscape(t)).join(', ')}]`);
  lines.push('---');
  lines.push('');
  lines.push(`# ${meeting.title}`);
  lines.push('');
  lines.push(`**Date:** ${meeting.date}  `);
  if (meeting.sourceFile) lines.push(`**Source:** ${meeting.sourceFile}  `);
  lines.push('');

  lines.push('## Decisions');
  lines.push('');
  if (decisions.length === 0) lines.push('_None recorded._', '');
  for (const d of decisions) {
    lines.push(`### [${d.type}] ${d.text}`);
    lines.push('');
    lines.push(`- Status: ${d.status}`);
    lines.push(`- Provenance: ${d.provenance.speaker} @ ${formatMs(d.provenance.startMs)}`);
    lines.push(quoteBlock(d.provenance));
    lines.push('');
  }

  lines.push('## Action Items');
  lines.push('');
  if (actionItems.length === 0) lines.push('_None recorded._', '');
  for (const a of actionItems) {
    const assignee = a.assignee ? ` — **${a.assignee}**` : '';
    const due = a.dueDate ? ` (due ${a.dueDate})` : '';
    lines.push(`- [${a.status === 'done' ? 'x' : ' '}] **${a.text}**${assignee}${due}`);
    lines.push(`  - Status: ${a.status}; Provenance: ${a.provenance.speaker} @ ${formatMs(a.provenance.startMs)}`);
    lines.push(`  - ${quoteBlock(a.provenance).replace(/\n/g, '\n  ')}`);
    if (a.taskId) lines.push(`  - Task: ${a.taskId}`);
    lines.push('');
  }

  lines.push('## Tasks');
  lines.push('');
  if (tasks.length === 0) lines.push('_None linked._', '');
  for (const t of tasks) {
    lines.push(`- [${t.status === 'done' ? 'x' : ' '}] ${t.title} (${t.status})`);
    if (t.assignee) lines.push(`  - Assignee: ${t.assignee}`);
    if (t.dueDate) lines.push(`  - Due: ${t.dueDate}`);
    if (t.sourceActionId) lines.push(`  - Source action: ${t.sourceActionId}`);
    lines.push('');
  }

  return lines.join('\n');
}

function csvEscape(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function exportCsv(ledger: Ledger): string {
  const header = ['kind', 'id', 'text', 'status', 'speaker', 'startMs', 'time', 'quote', 'assignee', 'dueDate', 'taskId', 'tags'];
  const rows: string[][] = [];
  for (const d of ledger.decisions) {
    rows.push(['decision', d.id, d.text, d.status, d.provenance.speaker, String(d.provenance.startMs), formatMs(d.provenance.startMs), d.provenance.quote, '', '', '', d.tags.join(' ')]);
  }
  for (const a of ledger.actionItems) {
    rows.push(['action', a.id, a.text, a.status, a.provenance.speaker, String(a.provenance.startMs), formatMs(a.provenance.startMs), a.provenance.quote, a.assignee ?? '', a.dueDate ?? '', a.taskId ?? '', '']);
  }
  for (const t of ledger.tasks) {
    rows.push(['task', t.id, t.title, t.status, '', '', '', '', t.assignee ?? '', t.dueDate ?? '', t.sourceActionId ?? '', t.tags.join(' ')]);
  }
  const lines = [header.map(csvEscape).join(',')];
  for (const r of rows) lines.push(r.map(csvEscape).join(','));
  return lines.join('\n') + '\n';
}

export function exportJson(ledger: Ledger): string {
  return JSON.stringify(ledger, null, 2) + '\n';
}

export function exportLedger(ledger: Ledger, format: ExportFormat): string {
  switch (format) {
    case 'markdown': return exportMarkdown(ledger);
    case 'csv': return exportCsv(ledger);
    case 'json': return exportJson(ledger);
  }
}
