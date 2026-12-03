/** Optional local-LLM extraction hook. No network required by default. */
import { spawn } from 'node:child_process';
import type { ActionItem, Decision, Utterance } from '../model/types.js';
import { validateDecision, validateActionItem } from '../model/validate.js';
import { extract } from './extract.js';

export interface LlmExtractor {
  /**
   * Extract decisions and action items from utterances.
   * Return null to signal "no opinion" (caller falls back to rules).
   * May throw; caller falls back to rules on error.
   */
  extract(utterances: Utterance[], meetingId: string): Promise<{ decisions: Decision[]; actionItems: ActionItem[] } | null>;
}

export interface LlmExtractionResult {
  decisions: Decision[];
  actionItems: ActionItem[];
}

/** Filter out LLM entries that fail validation; never let bad output through. */
function sanitize(result: LlmExtractionResult): LlmExtractionResult {
  return {
    decisions: (result.decisions ?? []).filter((d) => d && validateDecision(d).length === 0),
    actionItems: (result.actionItems ?? []).filter((a) => a && validateActionItem(a).length === 0),
  };
}

/**
 * Wraps a rule-based extractor; LLM is consulted only if provided and returns non-null.
 * LLM output is validated and sanitized; any error or null result falls back to rules.
 */
export async function extractWithLlm(
  utterances: Utterance[],
  meetingId: string,
  llm?: LlmExtractor,
  now?: () => string,
): Promise<LlmExtractionResult> {
  if (llm) {
    try {
      const llmResult = await llm.extract(utterances, meetingId);
      if (llmResult) {
        const clean = sanitize(llmResult);
        if (clean.decisions.length || clean.actionItems.length) return clean;
      }
    } catch {
      // fall through to rules
    }
  }
  return extract(utterances, { meetingId, now });
}

export interface CommandLlmOptions {
  command: string;
  args?: string[];
  timeoutMs?: number;
  /** Optional extra env vars. */
  env?: Record<string, string>;
}

/**
 * Local-LLM extractor that shells out to a local command (e.g. `ollama run`, a
 * Python script, or any offline CLI). The command receives a JSON payload on
 * stdin: { meetingId, utterances: [{id, speaker, startMs, text}] } and must
 * print a JSON object { decisions: [...], actionItems: [...] } on stdout.
 * No network is required unless the command itself uses one.
 */
export class CommandLlmExtractor implements LlmExtractor {
  constructor(private readonly opts: CommandLlmOptions) {}

  async extract(utterances: Utterance[], meetingId: string): Promise<LlmExtractionResult | null> {
    const payload = JSON.stringify({
      meetingId,
      utterances: utterances.map((u) => ({ id: u.id, speaker: u.speaker, startMs: u.startMs, text: u.text })),
    });
    const stdout = await new Promise<string>((resolve, reject) => {
      const child = spawn(this.opts.command, this.opts.args ?? [], {
        env: { ...process.env, ...this.opts.env },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '';
      let errOut = '';
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (errOut += d));
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`LLM command timed out after ${this.opts.timeoutMs ?? 60_000}ms`));
      }, this.opts.timeoutMs ?? 60_000);
      child.on('error', (e) => { clearTimeout(timer); reject(e); });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0) reject(new Error(`LLM command exited with code ${code}: ${errOut.slice(0, 500)}`));
        else resolve(out);
      });
      child.stdin.write(payload);
      child.stdin.end();
    });
    const parsed = JSON.parse(stdout);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
    };
  }
}
