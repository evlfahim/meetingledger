# MeetingLedger

> MeetingLedger is a local-first ledger that turns meeting transcripts into linked decisions and action items with full provenance (timestamp, speaker, source quote), exportable to Markdown/Obsidian and trackable as tasks.

Task: MeetingLedger: local-first meeting notes ledger that turns transcripts into linked decisions/actions with provenance; better than notes by tying to tasks and one-click export, later an Obsidian plugin #productivity #obsidian #web _(idea from Jarvis)_

## Why it is better than what exists
- tc39/notes and rwaldron/tc39-notes: static notes with no linkage to tasks or searchable provenance
- ethereum/pm: agenda/issue-driven but no transcript-to-decision extraction or one-click export
- WebAssembly/meetings and SanDiegoMachineLearning/bookclub: notes-only, no task linkage
- tobi/qmd: search engine over docs but not a meeting-notes ledger with decisions/actions

## Features
- Import a transcript (.txt/.vtt/.srt) and parse it into timestamped utterances
- Extract decisions and action items (rule-based + optional local LLM) with speaker, timestamp, and source quote as provenance
- Link decisions/actions to tasks (local task list, e.g. markdown checklist or SQLite) with status tracking
- One-click export to Markdown (Obsidian-compatible), CSV, and JSON with provenance preserved
- Search and filter ledger by meeting, tag, decision type, assignee, status
- Local-first storage (SQLite + markdown files), no paid services, works offline
- Obsidian plugin wrapper: core logic as a plain TypeScript library, plugin reads/writes vault notes

## Stack
TypeScript/Node (core library) + plain web UI (Vite) + SQLite (better-sqlite3) for local storage; markdown export for Obsidian

## Becoming a plugin
Core logic lives in a framework-agnostic TypeScript package (src/core) with no UI imports; the Obsidian plugin (later) imports the same package and renders a sidebar/command palette, reading/writing vault markdown notes and the local SQLite ledger

## Steps
- [x] 1. Set up npm project with TypeScript, vitest, and a src/core + src/ui layout; run `npm test` to confirm the harness passes
- [x] 2. Define the data model (Meeting, Utterance, Decision, ActionItem, Task) as TypeScript types and validate with a sample transcript fixture
- [x] 3. Implement transcript parser (.txt/.vtt/.srt) producing timestamped utterances; test with fixture
- [x] 4. Implement rule-based extraction of decisions and action items (keywords, 'decided', 'TODO', assignee patterns) with provenance; test against fixture
- [x] 5. Add optional local LLM extraction hook (behind an interface, no network required by default)
- [x] 6. Implement SQLite storage layer (meetings, utterances, decisions, actions, tasks) with CRUD and queries; test with in-memory DB
- [x] 7. Implement task linking: actions linked to tasks with status (open/done) and assignee; test round-trip
- [x] 8. Implement one-click export to Markdown (Obsidian-compatible), CSV, and JSON with provenance; test output snapshots
- [x] 9. Build the local web UI (Vite): import transcript, view ledger, filter/search, export button; verify with `npm run dev`
- [x] 10. Add CLI entry point (`meetingledger import/export/list`) wrapping the core library; test via CLI
- [x] 11. Write README: how to install, run the web UI and CLI, import a transcript, export to Obsidian, and how to wrap the core as an Obsidian plugin
- [x] 12. Prefix generated utterance/decision/action IDs with the meeting ID (e.g. utt-<meetingId>-1) in parser/extractor and re-test multi-import into one DB
- [x] 13. Catch ENOENT in CLI import and print a clean 'file not found: <path>' error with exit code 1
- [x] 14. Add a regression test importing two transcripts into the same SQLite DB and asserting no UNIQUE constraint failure
- [ ] 15. Verify Obsidian plugin wrapper path (core import from a plugin context) with a minimal smoke test or documented example
