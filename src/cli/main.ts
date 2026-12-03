#!/usr/bin/env node
/** MeetingLedger CLI: import/export/list wrapping the core library. */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  parseTranscript, toUtterances, extract, LedgerStore, exportLedger,
  type Ledger, type Meeting, type TranscriptFormat,
} from '../core/index.js';

const DEFAULT_DB = process.env.MEETINGLEDGER_DB ?? 'meetingledger.db';

function usage(): never {
  console.error(`Usage:
  meetingledger import <transcript-file> [--db <path>] [--title <title>] [--tags a,b]
  meetingledger list [--db <path>]
  meetingledger export <meeting-id> [--format markdown|csv|json] [--db <path>] [--out <file>]
  meetingledger help`);
  process.exit(2);
}

function parseArgs(argv: string[]): { cmd: string; args: string[]; flags: Record<string, string | boolean> } {
  const args: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { flags[key] = next; i++; }
      else flags[key] = true;
    } else args.push(a);
  }
  return { cmd: args.shift() ?? '', args, flags };
}

function flagStr(flags: Record<string, string | boolean>, key: string): string | undefined {
  const v = flags[key];
  return typeof v === 'string' ? v : undefined;
}

function dbPath(flags: Record<string, string | boolean>): string {
  return flagStr(flags, 'db') ?? DEFAULT_DB;
}

function cmdImport(args: string[], flags: Record<string, string | boolean>): void {
  const file = args[0];
  if (!file) usage();
  let content: string;
  try {
    content = readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      console.error(`file not found: ${file}`);
      process.exit(1);
    }
    throw err;
  }
  const ext = extname(file).slice(1).toLowerCase() as TranscriptFormat;
  const fmt: TranscriptFormat = ext === 'vtt' || ext === 'srt' || ext === 'txt' ? ext : 'txt';
  const parsed = parseTranscript(content, file);
  const meetingId = `mtg-${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const title = flagStr(flags, 'title') ?? basename(file, extname(file));
  const tags = (flagStr(flags, 'tags') ?? '').split(',').map((t) => t.trim()).filter(Boolean);
  const meeting: Meeting = {
    id: meetingId, title, date: now.slice(0, 10), sourceFile: file, format: fmt, tags, createdAt: now,
  };
  const utterances = toUtterances(parsed, meetingId);
  const { decisions, actionItems } = extract(utterances, { meetingId });
  const ledger: Ledger = { meeting, utterances, decisions, actionItems, tasks: [] };
  const store = new LedgerStore({ path: dbPath(flags) });
  try {
    store.insertLedger(ledger);
  } finally { store.close(); }
  console.log(`Imported "${title}" (${meetingId}): ${utterances.length} utterances, ${decisions.length} decisions, ${actionItems.length} action items`);
}

function cmdList(flags: Record<string, string | boolean>): void {
  const store = new LedgerStore({ path: dbPath(flags) });
  try {
    const meetings = store.listMeetings();
    if (meetings.length === 0) { console.log('No meetings imported yet.'); return; }
    for (const m of meetings) {
      const ledger = store.getLedger(m.id);
      const d = ledger?.decisions.length ?? 0;
      const a = ledger?.actionItems.length ?? 0;
      const t = ledger?.tasks.length ?? 0;
      console.log(`${m.id}  ${m.date}  ${m.title}  [${d} decisions, ${a} actions, ${t} tasks]`);
    }
  } finally { store.close(); }
}

function cmdExport(args: string[], flags: Record<string, string | boolean>): void {
  const meetingId = args[0];
  if (!meetingId) usage();
  const format = (flagStr(flags, 'format') ?? 'markdown') as 'markdown' | 'csv' | 'json';
  if (!['markdown', 'csv', 'json'].includes(format)) { console.error(`Unknown format: ${format}`); process.exit(2); }
  const store = new LedgerStore({ path: dbPath(flags) });
  try {
    const ledger = store.getLedger(meetingId);
    if (!ledger) { console.error(`Meeting not found: ${meetingId}`); process.exit(1); }
    const out = exportLedger(ledger, format);
    const outFile = flagStr(flags, 'out');
    if (outFile) { writeFileSync(outFile, out); console.log(`Exported ${format} to ${outFile}`); }
    else process.stdout.write(out);
  } finally { store.close(); }
}

const { cmd, args, flags } = parseArgs(process.argv.slice(2));
switch (cmd) {
  case 'import': cmdImport(args, flags); break;
  case 'list': cmdList(flags); break;
  case 'export': cmdExport(args, flags); break;
  case 'help': case '': usage(); break;
  default: console.error(`Unknown command: ${cmd}`); usage();
}
