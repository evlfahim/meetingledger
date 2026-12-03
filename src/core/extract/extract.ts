/** Rule-based extraction of decisions and action items from utterances. */
import type { ActionItem, Decision, Utterance } from '../model/types.js';

export interface ExtractOptions {
  meetingId: string;
  now?: () => string; // injectable clock for tests
}

const DECISION_RE = /\b(decided|decision|agreed|approved|confirmed|we(?:'ll| will| should| must)|let's (?:go|do|ship|keep|use))\b/i;
const ACTION_RE = /\b(action item|todo|to-do|action|need(?:s|ed)? to|will|own|draft|send|prepare|follow up|follow-up|assign)\b/i;
const ISO_DATE_RE = /\bby\s+(\d{4}-\d{2}-\d{2})\b/i;
const ASSIGNEE_PATTERNS = [
  /\b(?:assignee|owner|assigned to)\s*:?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
  /@([A-Za-z][A-Za-z.]+)/,
  /\b([A-Z][a-z]+)\s+(?:to|will|should|must|needs? to|is going to|is|is going)\b/,
];

function extractAssignee(text: string, speaker?: string): string | undefined {
  if (/\bI\s+(?:will|own|need|have to|am going to|will own|will draft|will send|will prepare)\b/i.test(text) && speaker) return speaker;
  for (const re of ASSIGNEE_PATTERNS) {
    const m = text.match(re);
    if (m) {
      const name = m[1].trim();
      if (!/^(the|we|i|you|they|it|this|that|there|here|let|can|could|would|should|will|must|need|needs|please|ok|okay|yes|no)$/i.test(name)) return name;
    }
  }
  return undefined;
}

function extractDueDate(text: string): string | undefined {
  const m = text.match(ISO_DATE_RE);
  return m ? m[1] : undefined;
}

function cleanText(text: string): string {
  return text.replace(/^(action item|todo|decision)\s*:\s*/i, '').trim();
}

export function extractDecisions(utterances: Utterance[], opts: ExtractOptions): Decision[] {
  const now = opts.now ?? (() => new Date().toISOString());
  const out: Decision[] = [];
  let n = 0;
  for (const u of utterances) {
    const text = u.text.trim();
    if (!text) continue;
    const isQuestion = /\?\s*$/.test(text);
    if (isQuestion) {
      if (/\b(decide|decision|decide on|should we|can we)\b/i.test(text)) {
        n++;
        out.push({
          id: `dec-${opts.meetingId}-${n}`,
          meetingId: opts.meetingId,
          type: 'question',
          text: cleanText(text),
          status: 'proposed',
          provenance: { utteranceId: u.id, speaker: u.speaker, startMs: u.startMs, quote: text },
          tags: [],
          createdAt: now(),
        });
      }
      continue;
    }
    if (DECISION_RE.test(text)) {
      n++;
      out.push({
        id: `dec-${opts.meetingId}-${n}`,
        meetingId: opts.meetingId,
        type: 'decision',
        text: cleanText(text),
        status: 'confirmed',
        provenance: { utteranceId: u.id, speaker: u.speaker, startMs: u.startMs, quote: text },
        tags: [],
        createdAt: now(),
      });
    }
  }
  return out;
}

export function extractActions(utterances: Utterance[], opts: ExtractOptions): ActionItem[] {
  const now = opts.now ?? (() => new Date().toISOString());
  const out: ActionItem[] = [];
  let n = 0;
  for (const u of utterances) {
    const text = u.text.trim();
    if (!text) continue;
    const isQuestion = /\?\s*$/.test(text);
    if (isQuestion) continue;
    if (!ACTION_RE.test(text)) continue;
    n++;
    out.push({
      id: `act-${opts.meetingId}-${n}`,
      meetingId: opts.meetingId,
      text: cleanText(text),
      assignee: extractAssignee(text, u.speaker),
      dueDate: extractDueDate(text),
      status: 'open',
      provenance: { utteranceId: u.id, speaker: u.speaker, startMs: u.startMs, quote: text },
      createdAt: now(),
    });
  }
  return out;
}

export function extract(utterances: Utterance[], opts: ExtractOptions): { decisions: Decision[]; actionItems: ActionItem[] } {
  return { decisions: extractDecisions(utterances, opts), actionItems: extractActions(utterances, opts) };
}
