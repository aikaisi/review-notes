# Review Notes

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/aikaisi.review-notes?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=aikaisi.review-notes)
[![Open VSX](https://img.shields.io/open-vsx/v/aikaisi/review-notes?label=Open%20VSX)](https://open-vsx.org/extension/aikaisi/review-notes)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Add local code review notes to any file without modifying source code — like commenting in a PR, but entirely local.

## Overview

**Review Notes** lets you annotate code with rich comments stored in a separate `.notes.json` file at the workspace root. Your source files stay untouched while you capture TODOs, bugs, questions, and ideas with full category, priority, and status tracking.

![Review Notes View](images/review_notes_view.png)

---

## Features

### Adding Notes

Add a note to any line in three ways:

1. **Right-click** a line → **Add Review Note**
2. Click the **+** gutter icon in the editor margin
3. Keyboard shortcut: `Ctrl+Shift+N` (Mac: `Cmd+Shift+N`)

A comment widget appears — type your note (Markdown supported) and click **Save Note**.

![Add Note Context Menu](images/review_notes_add_note_context_menu.png)
![Create Note](images/review_notes_create_note.png)

---

### Categories and Priorities

Organize notes with:

- **Categories**: 📋 TODO · 🐛 Bug · ❓ Question · 💡 Idea · 📝 Note
- **Priorities**: 🔴 High · 🟡 Medium · 🟢 Low

Change them via the note's action menu — the thread updates immediately.

![Edit Category](images/review_notes_edit_category.png)
![Edit Priority](images/review_notes_edit_priority_level.png)

---

### Resolve / Reopen

Mark a note as resolved when the issue is addressed. Resolved notes show a ✓ badge in the editor thread and a green checkmark in the sidebar. Reopen them at any time.

---

### Line Tracking

Notes automatically follow their code when lines are inserted or deleted above them — no manual adjustment needed.

---

### Tree View — Grouping and Filtering

The **Review Notes Explorer** sidebar gives a full project overview. Click any note to jump directly to its line.

**Group by:** File · Category · Priority · Status — toggle with the Group By button in the sidebar toolbar.

**Filter by:** Category, priority, status, or free-text search — use the Filter button to narrow the view.

![Tree View](images/review_notes_tree_view.png)

---

### Export

Export notes to **Markdown** or **HTML** report. A filter dialog lets you choose which categories, priorities, and statuses to include. The HTML report highlights high-priority notes and dims resolved ones.

---

### Status Bar

The status bar shows total notes, high-priority count, and resolved count. Click it to open the explorer.

---

### Editing and Deleting

- **Edit** note text via the pencil icon on the comment thread
- **Delete** from the thread or the sidebar trash icon
- Deletion shows a confirmation dialog (configurable)

---

## Settings

All settings are under `reviewNotes.*`:

| Setting | Default | Description |
|---------|---------|-------------|
| `defaultAuthor` | git user or `Anonymous` | Author name for new notes |
| `defaultPriority` | `medium` | Default priority for new notes |
| `defaultCategory` | `note` | Default category for new notes |
| `confirmDelete` | `true` | Ask for confirmation before deleting |
| `showStatusBar` | `true` | Show the status bar item |
| `enableLineTracking` | `true` | Auto-adjust note lines on edits |
| `showResolvedNotes` | `true` | Show resolved notes in the tree |
| `defaultGroupMode` | `file` | Default tree grouping (file/category/priority/status) |

---

## How Notes Are Stored

Notes are saved in `.notes.json` at the workspace root — never inside your source files.

![Notes JSON](images/notes_json.png)

**Private:** Add `.notes.json` to `.gitignore` to keep notes local.  
**Shared:** Commit `.notes.json` to share notes with your team.

---

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+N` / `Cmd+Shift+N` | Add Review Note at cursor |

---

## Contributing

Issues and pull requests welcome on [GitHub](https://github.com/aikaisi/review-notes).

## License

[MIT](LICENSE) © Abbas Al-Kaisi
