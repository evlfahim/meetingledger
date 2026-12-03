import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTranscript, toUtterances, detectFormat } from '../src/core/parser';

const fixture = readFileSync(join(__dirname, 'fixtures/sample-transcript.txt'), 'utf8');

describe('detectFormat', () => {
  it('detects by extension', () => {
    expect(detectFormat('a.vtt', '')).toBe('vtt');
    expect(detectFormat('a.srt', '')).toBe('srt');
    expect(detectFormat('a.txt', '')).toBe('txt');
  });
  it('detects by content when extension unknown', () => {
    expect(detectFormat('a.md', 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhi')).toBe('vtt');
    expect(detectFormat('a.md', '1\n00:00:01,000 --> 00:00:02,000\nhi')).toBe('srt');
  });
});

describe('parseTranscript txt', () => {
  it('parses the sample fixture into 7 utterances', () => {
    const u = parseTranscript(fixture, 'sample-transcript.txt');
    expect(u).toHaveLength(7);
    expect(u[0]).toMatchObject({ speaker: 'Alice', startMs: 1000, text: "Welcome everyone. Let's review the roadmap." });
    expect(u[2].startMs).toBe(15000);
    expect(u[6].startMs).toBe(45000);
    expect(u.map((x) => x.startMs)).toEqual([...u.map((x) => x.startMs)].sort((a, b) => a - b));
  });
});

describe('parseTranscript srt', () => {
  const srt = `1
00:00:01,000 --> 00:00:04,000
Alice: Hello there.

2
00:00:05,500 --> 00:00:08,000
Bob: Hi Alice.
`;
  it('parses srt with end times', () => {
    const u = parseTranscript(srt, 'x.srt');
    expect(u).toHaveLength(2);
    expect(u[0]).toMatchObject({ speaker: 'Alice', startMs: 1000, endMs: 4000, text: 'Hello there.' });
    expect(u[1]).toMatchObject({ speaker: 'Bob', startMs: 5500, endMs: 8000 });
  });
});

describe('parseTranscript vtt', () => {
  const vtt = `WEBVTT

00:00:01.000 --> 00:00:04.000
Alice: Hello there.

00:00:05.000 --> 00:00:08.000 align:start position:0%
Bob: Hi Alice.
`;
  it('parses vtt with cue settings', () => {
    const u = parseTranscript(vtt, 'x.vtt');
    expect(u).toHaveLength(2);
    expect(u[0]).toMatchObject({ speaker: 'Alice', startMs: 1000, endMs: 4000 });
    expect(u[1]).toMatchObject({ speaker: 'Bob', startMs: 5000, endMs: 8000 });
  });
});

describe('toUtterances', () => {
  it('assigns ids, meetingId and index', () => {
    const parsed = parseTranscript(fixture, 'sample-transcript.txt');
    const utterances = toUtterances(parsed, 'mtg-1');
    expect(utterances).toHaveLength(7);
    expect(utterances[0]).toMatchObject({ id: 'utt-mtg-1-1', meetingId: 'mtg-1', index: 0 });
    expect(utterances[6].id).toBe('utt-mtg-1-7');
  });
});
