// Minimal Obsidian plugin wrapper around the MeetingLedger core.
// In a real plugin, `obsidian` provides the Plugin/App types; here we only
// use the core package, which has no Obsidian or DOM dependencies.
import {
  parseTranscript,
  toUtterances,
  extract,
  LedgerStore,
  exportLedger,
} from 'meetingledger';

export interface VaultLike {
  create(path: string, content: string): Promise<unknown>;
}

export async function importTranscriptIntoVault(
  vault: VaultLike,
  transcriptPath: string,
  transcriptContent: string,
  meetingId: string,
): Promise<string> {
  const parsed = parseTranscript(transcriptContent, transcriptPath);
  const utterances = toUtterances(parsed, meetingId);
  const { decisions, actionItems } = extract(utterances, { meetingId });

  const store = new LedgerStore({ path: ':memory:' });
  store.insertMeeting({
    id: meetingId,
    title: transcriptPath,
    date: new Date().toISOString().slice(0, 10),
    sourceFile: transcriptPath,
    tags: ['meetingledger'],
    createdAt: new Date().toISOString(),
  });
  for (const u of utterances) store.insertUtterance(u);
  for (const d of decisions) store.insertDecision(d);
  for (const a of actionItems) store.insertAction(a);

  const ledger = store.getLedger(meetingId);
  const markdown = exportLedger(ledger!, 'markdown');
  await vault.create(`meetings/${meetingId}.md`, markdown);
  store.close();
  return markdown;
}
