import * as vscode from 'vscode';
import {
    Note,
    Priority,
    Category,
    NoteStatus,
    PRIORITY_CONFIG,
    CATEGORY_CONFIG,
    createNote
} from './utils';
import { NoteStorage } from './noteStorage';
import { getConfig } from './config';

class ReviewComment implements vscode.Comment {
    public id: string;
    public body: string | vscode.MarkdownString;
    public mode: vscode.CommentMode;
    public author: vscode.CommentAuthorInformation;
    public contextValue?: string;
    public label?: string;
    public timestamp?: Date;

    constructor(
        public note: Note,
        public parent?: vscode.CommentThread
    ) {
        this.id = note.id;
        this.body = new vscode.MarkdownString(note.text);
        (this.body as vscode.MarkdownString).isTrusted = true;
        this.mode = vscode.CommentMode.Preview;
        this.contextValue = note.status === 'resolved' ? 'reviewNoteResolved' : 'reviewNote';

        const priorityConfig = PRIORITY_CONFIG[note.priority];
        const categoryConfig = CATEGORY_CONFIG[note.category];

        const resolvedTag = note.status === 'resolved' ? ' ✓' : '';
        this.author = {
            name: `${categoryConfig.icon} ${categoryConfig.label} · ${priorityConfig.icon}${resolvedTag}`,
        };

        this.label = note.author;
        this.timestamp = new Date(note.timestamp);
    }

    public refresh(): void {
        this.body = new vscode.MarkdownString(this.note.text);
        (this.body as vscode.MarkdownString).isTrusted = true;
        this.contextValue = this.note.status === 'resolved' ? 'reviewNoteResolved' : 'reviewNote';

        const priorityConfig = PRIORITY_CONFIG[this.note.priority];
        const categoryConfig = CATEGORY_CONFIG[this.note.category];

        const resolvedTag = this.note.status === 'resolved' ? ' ✓' : '';
        this.author = {
            name: `${categoryConfig.icon} ${categoryConfig.label} · ${priorityConfig.icon}${resolvedTag}`,
        };

        this.label = this.note.author;
        this.timestamp = new Date(this.note.timestamp);
    }
}

export class ReviewNotesProvider {
    private commentController: vscode.CommentController;
    private threads: Map<string, vscode.CommentThread[]> = new Map();
    private noteThreadMap: Map<string, vscode.CommentThread> = new Map();
    private storage: NoteStorage;

    constructor(storage: NoteStorage, context: vscode.ExtensionContext) {
        this.storage = storage;

        this.commentController = vscode.comments.createCommentController(
            'reviewNotes',
            'Review Notes'
        );

        this.commentController.commentingRangeProvider = {
            provideCommentingRanges: (document: vscode.TextDocument) => {
                const lineCount = document.lineCount;
                return [new vscode.Range(0, 0, lineCount - 1, 0)];
            }
        };

        this.commentController.options = {
            placeHolder: 'Type your review note here (supports Markdown)...',
            prompt: 'Add Review Note',
        };

        this.registerCommands(context);
    }

    public updateStorage(newStorage: NoteStorage): void {
        this.storage = newStorage;
    }

    private getNoteIdForThread(thread: vscode.CommentThread): string | undefined {
        for (const [noteId, t] of this.noteThreadMap.entries()) {
            if (t === thread) {
                return noteId;
            }
        }
        return undefined;
    }

    private registerCommands(context: vscode.ExtensionContext): void {
        const commands: vscode.Disposable[] = [
            vscode.commands.registerCommand('reviewNotes.createNote', (reply: vscode.CommentReply) => {
                this.handleCreateNote(reply);
            }),

            vscode.commands.registerCommand('reviewNotes.saveNote', (comment: ReviewComment) => {
                this.handleSaveNote(comment);
            }),

            vscode.commands.registerCommand('reviewNotes.cancelNote', (comment: ReviewComment) => {
                if (comment.parent) {
                    comment.mode = vscode.CommentMode.Preview;
                    comment.parent.comments = comment.parent.comments.map(c => c);
                }
            }),

            vscode.commands.registerCommand('reviewNotes.deleteNote', (thread: vscode.CommentThread) => {
                this.handleDeleteNote(thread);
            }),

            vscode.commands.registerCommand('reviewNotes.discardNote', (reply: vscode.CommentReply) => {
                reply.thread.dispose();
            }),

            vscode.commands.registerCommand('reviewNotes.editNote', (comment: ReviewComment) => {
                if (comment.parent) {
                    comment.mode = vscode.CommentMode.Editing;
                    comment.parent.comments = comment.parent.comments.map(c => c);
                }
            }),

            vscode.commands.registerCommand('reviewNotes.resolveNote', (thread: vscode.CommentThread) => {
                this.handleSetStatus(thread, 'resolved');
            }),

            vscode.commands.registerCommand('reviewNotes.unresolveNote', (thread: vscode.CommentThread) => {
                this.handleSetStatus(thread, 'open');
            }),

            vscode.commands.registerCommand('reviewNotes.setPriorityHigh', (thread: vscode.CommentThread) =>
                this.handleSetPriority(thread, 'high')),
            vscode.commands.registerCommand('reviewNotes.setPriorityMedium', (thread: vscode.CommentThread) =>
                this.handleSetPriority(thread, 'medium')),
            vscode.commands.registerCommand('reviewNotes.setPriorityLow', (thread: vscode.CommentThread) =>
                this.handleSetPriority(thread, 'low')),

            vscode.commands.registerCommand('reviewNotes.setCategoryTodo', (thread: vscode.CommentThread) =>
                this.handleSetCategory(thread, 'todo')),
            vscode.commands.registerCommand('reviewNotes.setCategoryBug', (thread: vscode.CommentThread) =>
                this.handleSetCategory(thread, 'bug')),
            vscode.commands.registerCommand('reviewNotes.setCategoryQuestion', (thread: vscode.CommentThread) =>
                this.handleSetCategory(thread, 'question')),
            vscode.commands.registerCommand('reviewNotes.setCategoryIdea', (thread: vscode.CommentThread) =>
                this.handleSetCategory(thread, 'idea')),
            vscode.commands.registerCommand('reviewNotes.setCategoryNote', (thread: vscode.CommentThread) =>
                this.handleSetCategory(thread, 'note')),

            vscode.commands.registerCommand('reviewNotes.editProperties', (comment: ReviewComment) =>
                this.handleEditProperties(comment)),

            this.commentController
        ];

        context.subscriptions.push(...commands);
    }

    private replaceThreadComment(thread: vscode.CommentThread, note: Note): void {
        const newComment = new ReviewComment(note, thread);
        thread.comments = [newComment];
        thread.label = note.status === 'resolved' ? 'Review Note ✓' : 'Review Note';
        thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
    }

    private handleSetPriority(thread: vscode.CommentThread, priority: Priority): void {
        const noteId = this.getNoteIdForThread(thread);
        if (!noteId) return;

        this.storage.updateNotePriority(noteId, priority);
        const comment = thread.comments[0] as ReviewComment;
        if (comment) {
            comment.note.priority = priority;
            this.replaceThreadComment(thread, comment.note);
        }
    }

    private handleSetCategory(thread: vscode.CommentThread, category: Category): void {
        const noteId = this.getNoteIdForThread(thread);
        if (!noteId) return;

        this.storage.updateNoteCategory(noteId, category);
        const comment = thread.comments[0] as ReviewComment;
        if (comment) {
            comment.note.category = category;
            this.replaceThreadComment(thread, comment.note);
        }
    }

    private handleSetStatus(thread: vscode.CommentThread, status: NoteStatus): void {
        const noteId = this.getNoteIdForThread(thread);
        if (!noteId) return;

        this.storage.updateNoteStatus(noteId, status);
        const comment = thread.comments[0] as ReviewComment;
        if (comment) {
            comment.note.status = status;
            this.replaceThreadComment(thread, comment.note);
        }
    }

    private async handleEditProperties(comment: ReviewComment): Promise<void> {
        if (!comment.parent) return;

        const thread = comment.parent;
        const currentCategory = comment.note.category;
        const currentPriority = comment.note.priority;

        interface CategoryOption extends vscode.QuickPickItem { category: Category }
        const categoryOptions: CategoryOption[] = (
            ['todo', 'bug', 'question', 'idea', 'note'] as Category[]
        ).map(cat => ({
            label: `${CATEGORY_CONFIG[cat].icon} ${CATEGORY_CONFIG[cat].label}`,
            description: currentCategory === cat ? '$(check) Current' : '',
            category: cat,
        }));

        const pickedCategory = await vscode.window.showQuickPick(categoryOptions, {
            placeHolder: `Current: ${CATEGORY_CONFIG[currentCategory].icon} ${CATEGORY_CONFIG[currentCategory].label}`,
            title: 'Step 1/2: Category',
        });
        if (!pickedCategory) return;

        interface PriorityOption extends vscode.QuickPickItem { priority: Priority }
        const priorityOptions: PriorityOption[] = (
            ['high', 'medium', 'low'] as Priority[]
        ).map(pri => ({
            label: `${PRIORITY_CONFIG[pri].icon} ${PRIORITY_CONFIG[pri].label}`,
            description: currentPriority === pri ? '$(check) Current' : '',
            priority: pri,
        }));

        const pickedPriority = await vscode.window.showQuickPick(priorityOptions, {
            placeHolder: `Current: ${PRIORITY_CONFIG[currentPriority].icon} ${PRIORITY_CONFIG[currentPriority].label}`,
            title: 'Step 2/2: Priority',
        });
        if (!pickedPriority) return;

        const noteId = this.getNoteIdForThread(thread);
        if (!noteId) return;

        let needsRefresh = false;
        if (pickedCategory.category !== currentCategory) {
            this.storage.updateNoteCategory(noteId, pickedCategory.category);
            comment.note.category = pickedCategory.category;
            needsRefresh = true;
        }
        if (pickedPriority.priority !== currentPriority) {
            this.storage.updateNotePriority(noteId, pickedPriority.priority);
            comment.note.priority = pickedPriority.priority;
            needsRefresh = true;
        }

        if (needsRefresh) {
            this.replaceThreadComment(thread, comment.note);
        }
    }

    private async handleCreateNote(reply: vscode.CommentReply): Promise<void> {
        const thread = reply.thread;
        const text = reply.text.trim();
        if (!text) return;

        const line = thread.range?.start.line ?? 0;
        const config = getConfig();
        const note = createNote(line, text, config.defaultAuthor, config.defaultPriority, config.defaultCategory);

        this.storage.addNote(thread.uri, note);

        const comment = new ReviewComment(note, thread);
        thread.comments = [comment];
        thread.canReply = false;
        thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;

        this.noteThreadMap.set(note.id, thread);
        const fileThreads = this.threads.get(thread.uri.toString()) || [];
        if (!fileThreads.includes(thread)) {
            fileThreads.push(thread);
            this.threads.set(thread.uri.toString(), fileThreads);
        }
    }

    private handleSaveNote(comment: ReviewComment): void {
        if (!comment.parent) return;

        const thread = comment.parent;
        const noteId = comment.note.id;
        const newText = typeof comment.body === 'string' ? comment.body : comment.body.value;

        this.storage.updateNote(thread.uri, noteId, newText);
        comment.note.text = newText;
        comment.note.timestamp = Date.now();
        this.replaceThreadComment(thread, comment.note);
    }

    private async handleDeleteNote(thread: vscode.CommentThread): Promise<void> {
        const config = getConfig();
        if (config.confirmDelete) {
            const answer = await vscode.window.showWarningMessage(
                'Delete this review note?',
                { modal: false },
                'Delete',
                'Cancel'
            );
            if (answer !== 'Delete') return;
        }

        const noteId = this.getNoteIdForThread(thread);
        if (noteId) {
            this.storage.deleteNote(thread.uri, noteId);
            this.noteThreadMap.delete(noteId);
        }

        const fileThreads = this.threads.get(thread.uri.toString());
        if (fileThreads) {
            const index = fileThreads.indexOf(thread);
            if (index > -1) {
                fileThreads.splice(index, 1);
            }
        }

        thread.dispose();
    }

    public renderNotesForFile(uri: vscode.Uri): void {
        this.clearThreadsForFile(uri);

        const config = getConfig();
        const notes = this.storage.getNotesForFile(uri);
        if (notes.length === 0) return;

        const threads: vscode.CommentThread[] = [];
        for (const note of notes) {
            if (!config.showResolvedNotes && note.status === 'resolved') continue;
            const thread = this.createThreadFromNote(uri, note);
            threads.push(thread);
        }

        this.threads.set(uri.toString(), threads);
    }

    private createThreadFromNote(uri: vscode.Uri, note: Note): vscode.CommentThread {
        const range = new vscode.Range(note.line, 0, note.line, 0);
        const thread = this.commentController.createCommentThread(uri, range, []);

        const comment = new ReviewComment(note, thread);
        thread.comments = [comment];
        thread.canReply = false;
        thread.contextValue = 'reviewNoteThread';
        thread.label = note.status === 'resolved' ? 'Review Note ✓' : 'Review Note';
        thread.collapsibleState = vscode.CommentThreadCollapsibleState.Collapsed;

        this.noteThreadMap.set(note.id, thread);
        return thread;
    }

    public async addNoteAtLine(uri: vscode.Uri, line: number): Promise<void> {
        const range = new vscode.Range(line, 0, line, 0);
        const thread = this.commentController.createCommentThread(uri, range, []);
        thread.canReply = true;
        thread.contextValue = 'reviewNoteThread';
        thread.label = 'Review Note';
        thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
    }

    public refreshAllThreads(): void {
        if (vscode.window.activeTextEditor) {
            this.renderNotesForFile(vscode.window.activeTextEditor.document.uri);
        }
    }

    public clearThreadsForFile(uri: vscode.Uri): void {
        const fileThreads = this.threads.get(uri.toString());
        if (fileThreads) {
            for (const thread of fileThreads) {
                const noteId = this.getNoteIdForThread(thread);
                if (noteId) {
                    this.noteThreadMap.delete(noteId);
                }
                thread.dispose();
            }
            this.threads.delete(uri.toString());
        }
    }

    public expandThreadForNote(_uri: vscode.Uri, noteId: string): void {
        const thread = this.noteThreadMap.get(noteId);
        if (thread) {
            thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
        }
    }

    public clearAllThreads(): void {
        for (const threads of this.threads.values()) {
            threads.forEach(thread => thread.dispose());
        }
        this.threads.clear();
        this.noteThreadMap.clear();
    }

    public dispose(): void {
        this.clearAllThreads();
        this.commentController.dispose();
    }
}
