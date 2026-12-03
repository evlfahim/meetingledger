import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTranscript, toUtterances } from '../src/core/parser';
import { extractWithLlm, CommandLlmExtractor } from '../src/core/extract';
import type { LlmExtractor } from '../src/core/extract';

const fixture = readFileSync(join(__dirname, 'fixtures/sample-transcript.txt'), 'utf8');
const utterances = toUtterances(parseTranscript(fixture, 'sample-transcript.txt'), 'mtg-1');
const now = () => '2026-12-03T12:00:00.000Z';

describe('extractWithLlm hardening', () => {
  it('falls back to rules when LLM throws', async () => {
    const fake: LlmExtractor = { extract: async () => { throw new Error('boom'); } };
    const r = await extractWithLlm(utterances, 'mtg-1', fake, now);
    expect(r.decisions.length).toBeGreaterThan(0);
  });

  it('falls back to rules when LLM returns empty after sanitize', async () => {
    const fake: LlmExtractor = { extract: async () => ({ decisions: [{ id: '' } as never], actionItems: [] }) };
    const r = await extractWithLlm(utterances, 'mtg-1', fake, now);
    expect(r.decisions.length).toBeGreaterThan(0);
  });

  it('drops invalid LLM entries but keeps valid ones', async () => {
    const u = utterances[0];
    const fake: LlmExtractor = {
      extract: async () => ({
        decisions: [
          { id: 'd1', meetingId: 'mtg-1', type: 'decision', text: 'ok', status: 'confirmed', provenance: { utteranceId: u.id, speaker: u.speaker, startMs: u.startMs, quote: u.text }, tags: [], createdAt: now() },
          { id: '', meetingId: 'mtg-1', type: 'decision', text: 'bad', status: 'confirmed', provenance: { utteranceId: u.id, speaker: u.speaker, startMs: u.startMs, quote: u.text }, tags: [], createdAt: now() },
        ],
        actionItems: [],
      }),
    };
    const r = await extractWithLlm(utterances, 'mtg-1', fake, now);
    expect(r.decisions).toHaveLength(1);
    expect(r.decisions[0].id).toBe('d1');
  });
});

describe('CommandLlmExtractor', () => {
  it('shells out to a local command and parses JSON stdout', async () => {
    const script = `process.stdin.resume(); let d=''; process.stdin.on('data',c=>d+=c); process.stdin.on('end',()=>{ const p=JSON.parse(d); const u=p.utterances[0]; process.stdout.write(JSON.stringify({ decisions: [{ id:'d1', meetingId:p.meetingId, type:'decision', text:'from llm', status:'confirmed', provenance:{ utteranceId:u.id, speaker:u.speaker, startMs:u.startMs, quote:u.text }, tags:[], createdAt:'2026-12-03T12:00:00.000Z' }], actionItems: [] })); });`;
    const llm = new CommandLlmExtractor({ command: process.execPath, args: ['-e', script] });
    const r = await llm.extract(utterances, 'mtg-1');
    expect(r).not.toBeNull();
    expect(r!.decisions[0].text).toBe('from llm');
  });

  it('throws on non-zero exit / bad JSON (caller falls back)', async () => {
    const llm = new CommandLlmExtractor({ command: process.execPath, args: ['-e', 'process.exit(3)'] });
    await expect(llm.extract(utterances, 'mtg-1')).rejects.toThrow();
    const r = await extractWithLlm(utterances, 'mtg-1', llm, now);
    expect(r.decisions.length).toBeGreaterThan(0);
  });
});
