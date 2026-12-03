import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { importTranscriptIntoVault } from '../examples/obsidian-plugin/main';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = readFileSync(join(here, 'fixtures', 'sample-transcript.txt'), 'utf8');

describe('Obsidian plugin wrapper path', () => {
  it('imports core by package name and writes a vault note', async () => {
    const written: Record<string, string> = {};
    const vault = { create: async (path: string, content: string) => { written[path] = content; } };
    const md = await importTranscriptIntoVault(vault, 'sample-transcript.txt', fixture, 'mtg-plugin-smoke');
    expect(md).toContain('## Decisions');
    expect(md).toContain('## Action Items');
    expect(written['meetings/mtg-plugin-smoke.md']).toBe(md);
    expect(md).toContain('title:');
  });
});
