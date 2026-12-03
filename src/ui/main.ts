import {
  parseTranscript, toUtterances, extract, exportLedger, formatMs,
  type Ledger, type Decision, type ActionItem, type Task, type Meeting,
} from '../core/index.js';

const app = document.getElementById('app')!;

interface UIState {
  ledger: Ledger | null;
  filter: string;
  kind: 'all' | 'decision' | 'action' | 'task';
  status: string;
}

const state: UIState = { ledger: null, filter: '', kind: 'all', status: 'all' };

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildLedger(content: string, filename: string, title?: string): Ledger {
  const meetingId = uid('mtg');
  const parsed = parseTranscript(content, filename);
  const utterances = toUtterances(parsed, meetingId);
  const { decisions, actionItems } = extract(utterances, { meetingId });
  const meeting: Meeting = {
    id: meetingId,
    title: title || filename.replace(/\.[^.]+$/, '') || 'Untitled meeting',
    date: new Date().toISOString().slice(0, 10),
    sourceFile: filename,
    tags: [],
    createdAt: new Date().toISOString(),
  };
  return { meeting, utterances, decisions, actionItems, tasks: [] };
}

function matches(text: string, filter: string): boolean {
  return !filter || text.toLowerCase().includes(filter.toLowerCase());
}

function render(): void {
  app.innerHTML = '';
  app.appendChild(renderImport());
  if (state.ledger) {
    app.appendChild(renderToolbar());
    app.appendChild(renderLedger());
  }
}

function renderImport(): HTMLElement {
  const card = document.createElement('div');
  card.className = 'card';
  const h = document.createElement('h2');
  h.textContent = 'Import transcript';
  h.style.margin = '0 0 0.5rem';
  card.appendChild(h);

  const row = document.createElement('div');
  row.className = 'row';
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.txt,.vtt,.srt,text/plain';
  const title = document.createElement('input');
  title.type = 'text';
  title.placeholder = 'Meeting title (optional)';
  title.style.flex = '1';
  const btn = document.createElement('button');
  btn.textContent = 'Import';
  row.append(file, title, btn);
  card.appendChild(row);

  const ta = document.createElement('textarea');
  ta.placeholder = '…or paste transcript here (.txt / .vtt / .srt)';
  ta.style.marginTop = '0.5rem';
  card.appendChild(ta);

  const status = document.createElement('div');
  status.className = 'muted';
  status.style.marginTop = '0.4rem';
  card.appendChild(status);

  const doImport = (content: string, filename: string) => {
    if (!content.trim()) { status.textContent = 'Please provide a transcript.'; return; }
    state.ledger = buildLedger(content, filename, title.value.trim() || undefined);
    state.filter = ''; state.kind = 'all'; state.status = 'all';
    status.textContent = `Imported ${state.ledger.utterances.length} utterances → ${state.ledger.decisions.length} decisions, ${state.ledger.actionItems.length} action items.`;
    render();
  };

  btn.addEventListener('click', () => {
    if (ta.value.trim()) doImport(ta.value, 'pasted.txt');
    else if (file.files?.[0]) {
      const f = file.files[0];
      f.text().then((t) => doImport(t, f.name));
    } else status.textContent = 'Choose a file or paste transcript text.';
  });
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (f) f.text().then((t) => doImport(t, f.name));
  });
  return card;
}

function renderToolbar(): HTMLElement {
  const card = document.createElement('div');
  card.className = 'card';
  const l = state.ledger!;

  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  for (const k of ['all', 'decision', 'action', 'task'] as const) {
    const b = document.createElement('button');
    b.textContent = k === 'all' ? 'All' : k === 'decision' ? 'Decisions' : k === 'action' ? 'Actions' : 'Tasks';
    if (state.kind === k) b.classList.add('active');
    b.addEventListener('click', () => { state.kind = k; render(); });
    tabs.appendChild(b);
  }
  card.appendChild(tabs);

  const filters = document.createElement('div');
  filters.className = 'filters';
  const search = document.createElement('input');
  search.type = 'text';
  search.placeholder = 'Search decisions, actions, tasks…';
  search.value = state.filter;
  search.addEventListener('input', () => { state.filter = search.value; renderLedgerOnly(); });
  const statusSel = document.createElement('select');
  for (const s of ['all', 'open', 'in_progress', 'done', 'proposed', 'confirmed', 'cancelled']) {
    const o = document.createElement('option');
    o.value = s; o.textContent = s === 'all' ? 'All statuses' : s;
    if (state.status === s) o.selected = true;
    statusSel.appendChild(o);
  }
  statusSel.addEventListener('change', () => { state.status = statusSel.value; render(); });
  filters.append(search, statusSel);
  card.appendChild(filters);

  const exports = document.createElement('div');
  exports.className = 'row';
  exports.style.marginTop = '0.5rem';
  const title = document.createElement('span');
  title.className = 'muted';
  title.textContent = `${l.meeting.title} · ${l.meeting.date}`;
  exports.appendChild(title);
  for (const fmt of ['markdown', 'csv', 'json'] as const) {
    const b = document.createElement('button');
    b.className = 'secondary';
    b.textContent = `Export ${fmt.toUpperCase()}`;
    b.addEventListener('click', () => download(l, fmt));
    exports.appendChild(b);
  }
  const linkBtn = document.createElement('button');
  linkBtn.className = 'secondary';
  linkBtn.textContent = 'Link all actions to tasks';
  linkBtn.addEventListener('click', () => {
    const now = new Date().toISOString();
    for (const a of l.actionItems) {
      if (a.taskId) continue;
      const task: Task = {
        id: uid('task'), title: a.text, status: a.status === 'done' ? 'done' : 'open',
        assignee: a.assignee, dueDate: a.dueDate, tags: [], sourceActionId: a.id,
        createdAt: now, updatedAt: now,
      };
      l.tasks.push(task);
      a.taskId = task.id;
    }
    render();
  });
  exports.appendChild(linkBtn);
  card.appendChild(exports);
  return card;
}

function renderLedgerOnly(): void {
  const old = document.getElementById('ledger-list');
  if (old) old.remove();
  app.appendChild(renderLedger());
}

function renderLedger(): HTMLElement {
  const l = state.ledger!;
  const wrap = document.createElement('div');
  wrap.id = 'ledger-list';
  const items: { kind: string; text: string; status: string; html: () => HTMLElement }[] = [];

  for (const d of l.decisions) {
    if (state.kind !== 'all' && state.kind !== 'decision') continue;
    if (state.status !== 'all' && d.status !== state.status) continue;
    if (!matches(`${d.text} ${d.provenance.speaker} ${d.provenance.quote}`, state.filter)) continue;
    items.push({ kind: 'decision', text: d.text, status: d.status, html: () => decisionEl(d) });
  }
  for (const a of l.actionItems) {
    if (state.kind !== 'all' && state.kind !== 'action') continue;
    if (state.status !== 'all' && a.status !== state.status) continue;
    if (!matches(`${a.text} ${a.assignee ?? ''} ${a.provenance.speaker} ${a.provenance.quote}`, state.filter)) continue;
    items.push({ kind: 'action', text: a.text, status: a.status, html: () => actionEl(a) });
  }
  for (const t of l.tasks) {
    if (state.kind !== 'all' && state.kind !== 'task') continue;
    if (state.status !== 'all' && t.status !== state.status) continue;
    if (!matches(`${t.title} ${t.assignee ?? ''}`, state.filter)) continue;
    items.push({ kind: 'task', text: t.title, status: t.status, html: () => taskEl(t) });
  }

  const card = document.createElement('div');
  card.className = 'card';
  if (items.length === 0) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = 'No matching entries.';
    card.appendChild(e);
    return card;
  }
  for (const it of items) card.appendChild(it.html());
  return card;
}

function provenanceLine(p: { speaker: string; startMs: number }): string {
  return `${p.speaker} @ ${formatMs(p.startMs)}`;
}

function decisionEl(d: Decision): HTMLElement {
  const el = document.createElement('div');
  el.className = 'item';
  el.innerHTML = `
    <span class="badge decision">${d.type}</span>
    <strong>${escapeHtml(d.text)}</strong>
    <div class="meta">${provenanceLine(d.provenance)} · status: ${d.status}</div>
    <div class="quote">“${escapeHtml(d.provenance.quote)}”</div>`;
  return el;
}

function actionEl(a: ActionItem): HTMLElement {
  const el = document.createElement('div');
  el.className = 'item';
  const assignee = a.assignee ? ` — <strong>${escapeHtml(a.assignee)}</strong>` : '';
  const due = a.dueDate ? ` (due ${a.dueDate})` : '';
  const task = a.taskId ? ` · task: ${a.taskId}` : '';
  el.innerHTML = `
    <span class="badge action">action</span>
    <strong>${escapeHtml(a.text)}</strong>${assignee}${due}
    <div class="meta">${provenanceLine(a.provenance)} · status: <span class="status-${a.status === 'done' ? 'done' : 'open'}">${a.status}</span>${task}</div>
    <div class="quote">“${escapeHtml(a.provenance.quote)}”</div>`;
  return el;
}

function taskEl(t: Task): HTMLElement {
  const el = document.createElement('div');
  el.className = 'item';
  el.innerHTML = `
    <span class="badge task">task</span>
    <strong>${escapeHtml(t.title)}</strong>
    <div class="meta">${t.assignee ? `assignee: ${escapeHtml(t.assignee)} · ` : ''}${t.dueDate ? `due ${t.dueDate} · ` : ''}status: <span class="status-${t.status === 'done' ? 'done' : 'open'}">${t.status}</span>${t.sourceActionId ? ` · from ${t.sourceActionId}` : ''}</div>`;
  return el;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function download(l: Ledger, fmt: 'markdown' | 'csv' | 'json'): void {
  const content = exportLedger(l, fmt);
  const ext = fmt === 'markdown' ? 'md' : fmt;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${l.meeting.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'meeting'}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

render();
