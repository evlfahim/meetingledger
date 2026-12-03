# Changelog

## 0.1.0

Initial release.

- Transcript import and parsing (`.txt` / `.vtt` / `.srt`) into timestamped utterances
- Rule-based extraction of decisions and action items with speaker, timestamp and source-quote provenance; optional local-LLM extraction hook (`LlmExtractor`, `CommandLlmExtractor`)
- SQLite storage layer (`LedgerStore`): meetings, utterances, decisions, actions, tasks — CRUD, filtered queries, transactional insert, cascade deletes
- Task linking: actions linked to tasks with status (open/done) and assignee
- One-click export to Obsidian-compatible Markdown, CSV and JSON with provenance preserved
- Search and filter the ledger by meeting, tag, type, assignee and status
- Local web UI (Vite): import, ledger view, filters/search, export
- CLI: `meetingledger import/list/export`
- Framework-agnostic core (`src/core`) ready for an Obsidian plugin wrapper
