/** Transcript parser: .txt / .vtt / .srt -> timestamped utterances. */
import type { TranscriptFormat, Utterance } from '../model/types.js';

export interface ParsedUtterance {
  speaker: string;
  startMs: number;
  endMs?: number;
  text: string;
}

export function detectFormat(filename: string, content: string): TranscriptFormat {
  const ext = filename.toLowerCase().split('.').pop();
  if (ext === 'vtt') return 'vtt';
  if (ext === 'srt') return 'srt';
  if (ext === 'txt') return 'txt';
  const head = content.slice(0, 500);
  if (head.includes('WEBVTT')) return 'vtt';
  if (/\d{1,2}:\d{2}:\d{2}[,.]\d{3}/.test(head)) return 'srt';
  return 'txt';
}

function parseTimestamp(ts: string): number {
  // Accepts HH:MM:SS,mmm / HH:MM:SS.mmm / MM:SS,mmm / MM:SS.mmm
  const m = ts.trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/);
  if (m) {
    const h = m[1] ? parseInt(m[1], 10) : 0;
    const min = parseInt(m[2], 10);
    const sec = parseInt(m[3], 10);
    const ms = parseInt(m[4].padEnd(3, '0').slice(0, 3), 10);
    return ((h * 60 + min) * 60 + sec) * 1000 + ms;
  }
  // [HH:MM:SS] style
  const bracket = ts.trim().match(/^\[(\d{1,2}):(\d{2})(?::(\d{2}))?\]$/);
  if (bracket) {
    if (bracket[3] !== undefined) {
      return (parseInt(bracket[1], 10) * 3600 + parseInt(bracket[2], 10) * 60 + parseInt(bracket[3], 10)) * 1000;
    }
    return (parseInt(bracket[1], 10) * 60 + parseInt(bracket[2], 10)) * 1000;
  }
  throw new Error(`Unrecognized timestamp: ${ts}`);
}

function splitSpeaker(line: string): { speaker: string; text: string } {
  const m = line.match(/^([^:\n]{1,60}):\s*(.*)$/);
  if (m) return { speaker: m[1].trim(), text: m[2].trim() };
  return { speaker: 'Unknown', text: line.trim() };
}

function parseTxt(content: string): ParsedUtterance[] {
  const out: ParsedUtterance[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^\[([^\]]+)\]\s*(.*)$/);
    if (!m) continue;
    const startMs = parseTimestamp(`[${m[1]}]`);
    const { speaker, text } = splitSpeaker(m[2]);
    if (!text) continue;
    out.push({ speaker, startMs, text });
  }
  return out;
}

function parseSrt(content: string): ParsedUtterance[] {
  const out: ParsedUtterance[] = [];
  const blocks = content.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    // drop leading numeric index line
    if (/^\d+$/.test(lines[0])) lines.shift();
    const timeLine = lines.find((l) => l.includes('-->'));
    if (!timeLine) continue;
    const [startRaw, endRaw] = timeLine.split('-->').map((s) => s.trim().split(/\s+/)[0]);
    const startMs = parseTimestamp(startRaw);
    const endMs = endRaw ? parseTimestamp(endRaw) : undefined;
    const text = lines.filter((l) => l !== timeLine).join(' ').trim();
    if (!text) continue;
    const { speaker, text: t } = splitSpeaker(text);
    out.push({ speaker, startMs, endMs, text: t });
  }
  return out;
}

function parseVtt(content: string): ParsedUtterance[] {
  const out: ParsedUtterance[] = [];
  const body = content.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
  const blocks = body.split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('WEBVTT')) lines.shift();
    if (lines.length === 0) continue;
    const timeLine = lines.find((l) => l.includes('-->'));
    if (!timeLine) continue;
    const [startRaw, endRaw] = timeLine.split('-->').map((s) => s.trim().split(/\s+/)[0]);
    const startMs = parseTimestamp(startRaw);
    const endMs = endRaw ? parseTimestamp(endRaw) : undefined;
    const text = lines.filter((l) => l !== timeLine).join(' ').trim();
    if (!text) continue;
    const { speaker, text: t } = splitSpeaker(text);
    out.push({ speaker, startMs, endMs, text: t });
  }
  return out;
}

export function parseTranscript(content: string, filename = 'transcript.txt'): ParsedUtterance[] {
  const fmt = detectFormat(filename, content);
  let utterances: ParsedUtterance[];
  if (fmt === 'vtt') utterances = parseVtt(content);
  else if (fmt === 'srt') utterances = parseSrt(content);
  else utterances = parseTxt(content);
  utterances.sort((a, b) => a.startMs - b.startMs);
  return utterances;
}

export function toUtterances(
  parsed: ParsedUtterance[],
  meetingId: string,
  idPrefix = 'utt'
): Utterance[] {
  return parsed.map((p, i) => ({
    id: `${idPrefix}-${meetingId}-${i + 1}`,
    meetingId,
    speaker: p.speaker,
    startMs: p.startMs,
    endMs: p.endMs,
    text: p.text,
    index: i,
  }));
}
