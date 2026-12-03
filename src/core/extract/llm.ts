/** Optional local-LLM extraction hook. No network required by default. */
import type { ActionItem, Decision, Utterance } from '../model/types';
import { extract } from './extract';

export interface LlmExtractor {
  extract(utterances: Utterance[], meetingId: string): Promise<{ decisions: Decision[]; actionItems: ActionItem[] } | null>;
}

/** Wraps a rule-based extractor; LLM is consulted only if provided and returns non-null. */
export async function extractWithLlm(
  utterances: Utterance[],
  meetingId: string,
  llm?: LlmExtractor,
  now?: () => string,
): Promise<{ decisions: Decision[]; actionItems: ActionItem[] }> {
  if (llm) {
    const llmResult = await llm.extract(utterances, meetingId);
    if (llmResult) return llmResult;
  }
  return extract(utterances, { meetingId, now });
}
