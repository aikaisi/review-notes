# Change Log

All notable changes to the "Review Notes" extension will be documented in this file.

## [0.3.0] - 2026-04-17

### Added
- **Resolve / Reopen**: Mark notes as resolved (✓) or reopen them — from both the editor and the sidebar
- **Line Tracking**: Notes automatically follow their code when lines are added or removed above them
- **Tree Grouping**: Group the sidebar by File, Category, Priority, or Status via the new "Group By" button
- **Tree Filtering**: Filter notes by category, priority, status, or free-text search
- **Status Bar**: Shows total notes, high-priority count, and resolved count — click to open the explorer
- **Export Filters**: Choose what to include (by category, priority, status) before exporting to Markdown or HTML
- **User Settings**: Configure default author, priority, category, delete confirmation, status bar visibility, line tracking, resolved note visibility, and default grouping mode under `reviewNotes.*`
- **Delete Confirmation**: Notes now ask for confirmation before deletion (configurable via `reviewNotes.confirmDelete`)
- **Resolve from Tree**: Inline resolve/reopen buttons on each note in the sidebar

### Fixed
- **Workspace switch bug**: Switching between workspace folders now correctly updates the tree view and storage
- **File watcher loop**: Saving notes no longer triggers an unnecessary reload cycle
- **Default priority inconsistency**: New notes now use the configurable default priority (was hardcoded to `low`)
- **Thread-note mapping**: Replaced untyped `__noteId` hack with a proper bidirectional Map

### Improved
- Resolved notes display a ✓ badge in comment threads and a green checkmark in the tree view
- Export HTML report now includes a "Resolved" summary card and dims resolved notes
- Tree view note items show richer tooltips with status information
- Cleaner code architecture: new `config.ts`, `lineTracker.ts`, and `statusBar.ts` modules

### Changed
- Notes data model now includes a `status` field (`open` | `resolved`); existing notes are automatically migrated to `open`
- Minimum recommended VS Code version remains `1.85.0`

## [0.2.0] - 2024-12-24

### Added
- **Note Editing**: Edit note text directly via the pencil icon
- **Sidebar Actions**: Delete notes directly from the Review Notes Explorer sidebar
- **Priority Levels**: Set priority (🔴 High, 🟡 Medium, 🟢 Low)
- **Note Categories**: Choose from TODO, 🐛 BUG, ❓ QUESTION, 💡 IDEA, or 📝 NOTE
- **Advanced UI**: Clean comment headers showing only icons and metadata
- **Markdown Support**: Notes render with full Markdown formatting
- **Keyboard Shortcut**: `Ctrl+Shift+N` (Mac: `Cmd+Shift+N`)
- **Navigation**: Click notes in sidebar to auto-navigate and expand the thread
- **Export**: Generate Markdown or HTML reports
- **Context Menus**: Comprehensive menus for adding, editing, and deleting notes

### Improved
- **Property Editing**: Two-step QuickPick for easier Category & Priority selection
- **Creation Flow**: Added "Discard" button to cancel note creation easily
- **Visuals**: refined icons and better spacing in comment threads

### Changed
- Notes now display with category icons and priority badges
- Improved note formatting with author and timestamp display

### Fixed
- Backward compatibility with v0.1.0 `.notes.json` files

## [0.1.0] - 2024-12-24

### Added
- Initial release
- Add review notes to any line of code via right-click context menu or gutter + icon
- Notes appear as native VS Code comment threads
- All notes stored locally in `.notes.json` at workspace root
- Multi-root workspace support
- File watching for external changes to `.notes.json`
- Delete notes via comment thread menu
- Cross-platform support (Windows, macOS, Linux)
