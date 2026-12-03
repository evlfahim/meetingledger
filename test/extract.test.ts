import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTranscript, toUtterances } from '../src/core/parser';
import { extract, extractDecisions, extractActions, extractWithLlm } from '../src/core/extract';
import type { LlmExtractor } from '../src/core/extract';

const fixture = readFileSync(join(__dirname, 'fixtures/sample-transcript.txt'), 'utf8');
const utterances = toUtterances(parseTranscript(fixture, 'sample-transcript.txt'), 'mtg-1');
const now = () => '2026-12-03T12:00:00.000Z';

describe('rule-based extraction on fixture', () => {
  it('extracts decisions with provenance', () => {
    const decisions = extractDecisions(utterances, { meetingId: 'mtg-1', now });
    const confirmed = decisions.filter((d) => d.type === 'decision');
    expect(confirmed.length).toBeGreaterThanOrEqual(2);
    expect(confirmed.some((d) => d.text.includes('v2 API'))).toBe(true);
    expect(confirmed.some((d) => d.text.includes('pricing model'))).toBe(true);
    for (const d of decisions) {
      expect(d.provenance.utteranceId).toBeTruthy();
      expect(d.provenance.quote).toBeTruthy();
      expect(d.provenance.speaker).toBeTruthy();
      expect(d.meetingId).toBe('mtg-1');
    }
  });

  it('extracts a question decision', () => {
    const decisions = extractDecisions(utterances, { meetingId: 'mtg-1', now });
    const q = decisions.find((d) => d.type === 'question');
    expect(q).toBeDefined();
    expect(q!.text).toContain('pricing model');
  });

  it('extracts action items with assignee and due date', () => {
    const actions = extractActions(utterances, { meetingId: 'mtg-1', now });
    expect(actions.length).toBeGreaterThanOrEqual(2);
    const runbook = actions.find((a) => a.text.toLowerCase().includes('runbook'));
    expect(runbook).toBeDefined();
    expect(runbook!.assignee).toBe('Bob');
    expect(runbook!.dueDate).toBe('2026-12-10');
    const docs = actions.find((a) => a.text.toLowerCase().includes('migration docs'));
    expect(docs).toBeDefined();
    expect(docs!.assignee).toBe('Bob');
  });

  it('extract() returns both decisions and actions', () => {
    const { decisions, actionItems } = extract(utterances, { meetingId: 'mtg-1', now });
    expect(decisions.length).toBeGreaterThan(0);
    expect(actionItems.length).toBeGreaterThan(0);
  });
});

describe('extractWithLlm', () => {
  it('falls back to rule-based when no LLM provided', async () => {
    const r = await extractWithLlm(utterances, 'mtg-1', undefined, now);
    expect(r.decisions.length).toBeGreaterThan(0);
  });
  it('uses LLM result when provided', async () => {
    const u = utterances[0];
    const fake: LlmExtractor = { extract: async () => ({ decisions: [{ id: 'd1', meetingId: 'mtg-1', type: 'decision' as const, text: 'from llm', status: 'confirmed', provenance: { utteranceId: u.id, speaker: u.speaker, startMs: u.startMs, quote: u.text }, tags: [], createdAt: now() }], actionItems: [] }) };
    const r = await extractWithLlm(utterances, 'mtg-1', fake, now);
    expect(r.decisions).toHaveLength(1);
    expect(r.decisions[0].id).toBe('d1');
  });

  it('falls back when LLM returns empty result', async () => {
    const fake = { extract: async () => ({ decisions: [], actionItems: [] }) };
    const r = await extractWithLlm(utterances, 'mtg-1', fake, now);
    expect(r.decisions.length).toBeGreaterThan(0);
  });
  it('falls back when LLM returns null', async () => {
    const fake = { extract: async () => null };
    const r = await extractWithLlm(utterances, 'mtg-1', fake, now);
    expect(r.decisions.length).toBeGreaterThan(0);
  });
});
