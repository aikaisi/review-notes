# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

VS Code extension ("Review Notes") that lets users attach local, line-anchored review comments to any file without modifying the source. Notes persist to a single `.notes.json` at the workspace root. Published to both the VS Code Marketplace and Open VSX (for VSCodium/Antigravity).

## Common Commands

Everyday development flows are wrapped in `just` — prefer these over raw npm.

- `just watch` — `tsc --watch` (main dev loop; outputs to `out/`)
- `just compile` — one-shot TypeScript build
- `just lint` — ESLint over `src/`
- `just rebuild` — clean `out/` + `*.vsix`, then compile
- `just package` — produce a `.vsix` via `vsce package`
- `just install-local` — install the built `.vsix` into VS Code

To debug interactively, press F5 in VS Code — the `Run Extension` launch config spawns an Extension Development Host.

Publishing (requires `VSCODE_PAT` / `OVSX_TOKEN` env vars):

- `just release-patch` / `release-minor` / `release-major` — bump version and publish to **both** marketplaces
- `just publish-vscode` / `publish-openvsx` — single-target publish

Tests: `npm test` runs mocha tests via `@vscode/test-electron`. Test files live in `src/test/suite/*.test.ts`.

## Architecture

The extension is organized around a single shared `NoteStorage` instance; everything else is a view, command layer, or utility over it.

### Data flow

```
.notes.json  <──>  NoteStorage  ──>  ReviewNotesProvider  (inline comment threads in editor)
                        │         ──>  NotesTreeProvider     (sidebar tree view with grouping & filters)
                        │         ──>  exportProvider         (markdown / html export with filter dialog)
                        │         ──>  StatusBarManager       (status bar note counts)
                        ↑
                   FileSystemWatcher (reloads on external edits; skips self-saves via isSelfSaving flag)
                   LineTracker       (adjusts note.line on document edits)
                   config.ts         (reads reviewNotes.* settings, notifies on change)
```

`extension.ts` is the composition root: it resolves the workspace root, constructs `NoteStorage`, wires all consumers and listeners, and registers top-level commands. All other commands are registered by their owning module.

### Key files

- **src/utils.ts** — shared types (`Note`, `Priority`, `Category`, `NoteStatus`, `GroupMode`, `FilterState`), display configs, `createNote`, `migrateNote`, path normalization, `matchesFilter`, `debounce`.
- **src/config.ts** — reads `reviewNotes.*` VS Code settings; exposes `getConfig()` and `onConfigChange()`.
- **src/noteStorage.ts** — single source of truth. Holds `Map<relativePath, Note[]>`, persists via 500ms-debounced write with a `isSelfSaving` flag to prevent watcher feedback loops. Exposes `getNotesForFileInternal()` for the line tracker to mutate in place.
- **src/lineTracker.ts** — listens to `onDidChangeTextDocument`, computes line deltas from content changes (processed bottom-to-top), adjusts `note.line` values, and triggers a save.
- **src/reviewNotesProvider.ts** — adapts VS Code's Comments API. Uses `noteThreadMap: Map<noteId, CommentThread>` for bidirectional thread-note lookup. Inner `ReviewComment` sets `contextValue` to `reviewNote` or `reviewNoteResolved` to toggle resolve/unresolve menu items. Delete operations go through a confirmation dialog when `reviewNotes.confirmDelete` is enabled.
- **src/notesTreeProvider.ts** — `TreeDataProvider` with four grouping modes (file, category, priority, status) and a `FilterState` for multi-criteria filtering. `registerTreeViewCommands` also registers grouping, filtering, and resolve-from-tree commands.
- **src/exportProvider.ts** — Markdown and HTML exporters. Both show a filter dialog before export (category, priority, status multi-select). HTML uses inline CSS with Catppuccin-ish palette.
- **src/statusBar.ts** — shows total notes, high-priority count, and resolved count. Clicking focuses the tree view.
- **src/workspaceManager.ts** — detects workspace folder switches so storage and all consumers can be rebuilt.

### Storage format

`.notes.json` is `{ [relativePath]: Note[] }`. Paths are normalized to forward-slashes and prefixed with `./`. The `Note` type includes `status: 'open' | 'resolved'`. Notes from older versions missing the `status` field are automatically migrated to `'open'` via `migrateNote`.

### User settings

All settings live under `reviewNotes.*` and are declared in `package.json` `contributes.configuration`. `config.ts` provides typed access. When settings change, `extension.ts` listens via `onConfigChange()` and updates the status bar visibility, line tracker, and refreshes the tree/editor.

### Commands and menus

~30 commands spanning: editor context menu, keybinding (`Ctrl+Shift+N` / `Cmd+Shift+N`), comment-thread menus, comment menus, tree view title bar (group-by, filter, refresh, clear-filter, export), and tree item inline actions (resolve/reopen, delete). The `when` clauses use `comment =~ /^reviewNote/` to match both `reviewNote` and `reviewNoteResolved` context values.

### Activation

`activationEvents: ["onStartupFinished"]` — bails with a warning if no workspace folder is open.

## Gotchas

- **Refreshing comment threads**: after mutating a `ReviewComment`, reassign `thread.comments = thread.comments.map(c => c)` to force re-render.
- **Self-save flag**: `isSelfSaving` in NoteStorage prevents the file watcher from triggering a redundant reload after the extension's own writes. The flag resets after 200ms.
- **Line tracker ordering**: content changes must be processed bottom-to-top (sorted by descending start line) to avoid cascading offset errors.
- **Line numbers**: `Note.line` is 0-indexed internally; UI/export render `line + 1`.
- **Debounced saves**: `storage.save()` is debounced 500ms. For immediate reads after mutation, use the in-memory map via `getAllNotes()`.
