# MeetingLedger

Local-first ledger that turns meeting transcripts into linked decisions and action items with full provenance (timestamp, speaker, source quote), exportable to Markdown/Obsidian and trackable as tasks.

No paid services, works offline. Core logic is a framework-agnostic TypeScript library (`src/core`) with no UI imports; a Vite web UI and a CLI wrap it.

## Install

```bash
npm install
npm run build   # compiles the core library + CLI to dist/
```

Requires Node.js 20+. `better-sqlite3` is a native dependency (prebuilt binaries are used when available).

## Run the web UI

```bash
npm run dev        # dev server on http://localhost:5173
npm run build:ui   # production bundle in dist-ui/
npm run preview    # serve the production bundle
```

The UI lets you import a transcript (file picker or paste), auto-parses it, extracts decisions/actions via the rule-based extractor, renders the ledger with kind tabs (All/Decisions/Actions/Tasks), text search and status filters, links actions to tasks, and exports Markdown/CSV/JSON (downloads via Blob).

## CLI

```bash
npm run cli -- help
npm run cli -- import <transcript.txt|.vtt|.srt> [--db <path>] [--title <title>] [--tags a,b]
npm run cli -- list [--db <path>]
npm run cli -- export <meeting-id> [--format markdown|csv|json] [--db <path>] [--out <file>]
```

After `npm run build`, the `meetingledger` bin is available (`dist/src/cli/main.js`). The default database is `meetingledger.db` in the current directory; override with `--db <path>` or the `MEETINGLEDGER_DB` environment variable.

Example:

```bash
npm run cli -- import test/fixtures/sample-transcript.txt --title "Sprint planning" --tags planning
npm run cli -- list
npm run cli -- export <meeting-id> --format markdown --out sprint-planning.md
```

## Import a transcript

Supported formats: `.txt` (plain text, one speaker line per utterance), `.vtt` (WebVTT) and `.srt` (SubRip). The parser produces timestamped utterances; the rule-based extractor then finds decisions ("decided", "we will", "let's") and action items ("TODO", "action", assignee patterns) with speaker, timestamp and source quote as provenance.

Programmatically:

```ts
import { parseTranscript, toUtterances, extract, LedgerStore } from 'meetingledger';

const parsed = parseTranscript(content, 'transcript.vtt');
const utterances = toUtterances(parsed, meetingId);
const { decisions, actionItems } = extract(utterances, { meetingId });
```

An optional local LLM extractor can be plugged in via the `LlmExtractor` interface (`extractWithLlm`); `CommandLlmExtractor` shells out to an offline CLI (JSON on stdin, JSON on stdout, timeout, non-zero exit error). No network is required by default.

## Export to Obsidian

```bash
npm run cli -- export <meeting-id> --format markdown --out note.md
```

The Markdown export is Obsidian-compatible: YAML frontmatter (`title`, `date`, `meeting-id`, `tags`), `## Decisions` and `## Action Items` sections with provenance (speaker, timestamp, quote block), and a `## Tasks` section linking actions to tasks. Drop the file into your vault and it renders as a note with tags and links. CSV and JSON exports are also available for spreadsheets and downstream tooling.

## Core library & Obsidian plugin

The core lives in `src/core` and has no UI imports:

- `model` — TypeScript types (Meeting, Utterance, Decision, ActionItem, Task, Ledger) + validation
- `parser` — `.txt`/`.vtt`/`.srt` parsing into timestamped utterances
- `extract` — rule-based extraction + `LlmExtractor` interface
- `storage` — `LedgerStore` (better-sqlite3): meetings/utterances/decisions/actions/tasks tables, CRUD, filtered queries, transactional insert, cascade deletes
- `export` — `exportMarkdown` / `exportCsv` / `exportJson` / `exportLedger`

To wrap it as an Obsidian plugin:

1. Build the core (`npm run build`) and import it from the plugin (`import { LedgerStore, parseTranscript, extract, exportLedger } from 'meetingledger'`).
2. In the plugin's `main.ts`, register a command (e.g. "Import transcript") that reads a `.txt`/`.vtt`/`.srt` file, runs the core pipeline, and writes the Obsidian-compatible Markdown export into the vault via `app.vault.create()`.
3. Register a sidebar view that renders the ledger from `LedgerStore` (or from vault notes) and offers export/link actions.
4. Keep the plugin thin: all parsing/extraction/storage logic stays in the core package so the web UI, CLI and plugin share one implementation.

A minimal, dependency-free example lives at `examples/obsidian-plugin/main.ts` (`importTranscriptIntoVault`). It imports the core by package name, parses a transcript, extracts decisions/actions, stores them in an in-memory `LedgerStore`, exports Markdown, and writes it to the vault through a tiny `VaultLike` interface. It is exercised by `test/obsidian-plugin.test.ts`, which runs the full pipeline against the sample fixture and asserts the vault note is created with the expected sections — a smoke test that the core is importable from a plugin context.

## Development

```bash
npm test           # vitest suite
npm run typecheck  # tsc --noEmit
```

Tests use in-memory SQLite and temp files; no network access is required.
