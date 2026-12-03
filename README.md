# MeetingLedger

Local-first ledger that turns meeting transcripts into linked decisions and action items with full provenance (timestamp, speaker, source quote) — exportable to Markdown/Obsidian and trackable as tasks.

![Desktop screenshot](docs/screenshots/desktop.png)

![Mobile screenshot](docs/screenshots/mobile.png)

## Why it's better

| Tool | Notes | Task linkage | Provenance | One-click export |
| --- | --- | --- | --- | --- |
| tc39/notes, rwaldron/tc39-notes | ✅ | ❌ | ❌ | ❌ |
| ethereum/pm | ✅ | agenda/issues only | ❌ | ❌ |
| WebAssembly/meetings, SanDiegoMachineLearning/bookclub | ✅ | ❌ | ❌ | ❌ |
| tobi/qmd | search over docs | ❌ | ❌ | ❌ |
| **MeetingLedger** | ✅ | ✅ | ✅ (timestamp + speaker + quote) | ✅ Markdown/CSV/JSON |

## Features

- Import transcripts (`.txt` / `.vtt` / `.srt`) and parse them into timestamped utterances
- Rule-based extraction of decisions and action items (with an optional local-LLM hook) — every item carries speaker, timestamp and source quote
- Link actions to tasks with status tracking (open/done) and assignees
- One-click export to Obsidian-compatible Markdown, CSV and JSON
- Search and filter the ledger by meeting, tag, type, assignee and status
- Local-first storage (SQLite + markdown files) — no paid services, works offline
- Framework-agnostic core (`src/core`) — the same library backs the web UI, CLI and a future Obsidian plugin

## Install

```bash
npm install
npm run build   # compiles the core library + CLI to dist/
```

Requires Node.js 20+. `better-sqlite3` is a native dependency (prebuilt binaries are used when available).

## Run

### Web UI

```bash
npm run dev        # dev server on http://localhost:5173
npm run build:ui   # production bundle in dist-ui/
npm run preview    # serve the production bundle
```

The UI lets you import a transcript (file picker or paste), auto-parses it, extracts decisions/actions, renders the ledger with kind tabs (All/Decisions/Actions/Tasks), text search and status filters, links actions to tasks, and exports Markdown/CSV/JSON.

### CLI

```bash
npm run cli -- help
npm run cli -- import <transcript.txt|.vtt|.srt> [--db <path>] [--title <title>] [--tags a,b]
npm run cli -- list [--db <path>]
npm run cli -- export <meeting-id> [--format markdown|csv|json] [--db <path>] [--out <file>]
```

After `npm run build`, the `meetingledger` bin is available (`dist/src/cli/main.js`). The default database is `meetingledger.db` in the current directory; override with `--db <path>` or the `MEETINGLEDGER_DB` environment variable.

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

## Tests

```bash
npm test           # vitest suite (in-memory SQLite, temp files, no network)
npm run typecheck  # tsc --noEmit
```

## Obsidian plugin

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
