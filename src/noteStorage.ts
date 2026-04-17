import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Note, NoteStatus, getRelativePath, normalizeFilePath, debounce, migrateNote, Priority, Category } from './utils';

const NOTES_FILENAME = '.notes.json';

export type NotesData = { [relativePath: string]: Note[] };
export type NoteChangeListener = () => void;

export class NoteStorage {
    private workspaceRoot: string;
    private notesFilePath: string;
    private notes: Map<string, Note[]> = new Map();
    private fileWatcher: vscode.FileSystemWatcher | undefined;
    private saveDebounced: () => void;
    private changeListeners: NoteChangeListener[] = [];
    private isSelfSaving = false;

    constructor(workspaceRoot: string) {
        this.workspaceRoot = workspaceRoot;
        this.notesFilePath = path.join(workspaceRoot, NOTES_FILENAME);
        this.saveDebounced = debounce(() => this.saveNow(), 500);
    }

    public getWorkspaceRoot(): string {
        return this.workspaceRoot;
    }

    public onDidChange(listener: NoteChangeListener): vscode.Disposable {
        this.changeListeners.push(listener);
        return new vscode.Disposable(() => {
            const index = this.changeListeners.indexOf(listener);
            if (index > -1) {
                this.changeListeners.splice(index, 1);
            }
        });
    }

    private notifyChange(): void {
        for (const listener of this.changeListeners) {
            listener();
        }
    }

    public async load(): Promise<void> {
        try {
            if (fs.existsSync(this.notesFilePath)) {
                const content = await fs.promises.readFile(this.notesFilePath, 'utf-8');
                const data: NotesData = JSON.parse(content);

                this.notes.clear();
                for (const [filePath, notes] of Object.entries(data)) {
                    const migratedNotes = notes.map(note => migrateNote(note));
                    this.notes.set(normalizeFilePath(filePath), migratedNotes);
                }

                console.log(`Review Notes: Loaded ${this.getTotalNoteCount()} notes`);
            }
        } catch (error) {
            console.error('Review Notes: Failed to load notes:', error);
            vscode.window.showErrorMessage('Review Notes: Failed to load notes file');
        }
    }

    public getTotalNoteCount(): number {
        let count = 0;
        for (const notes of this.notes.values()) {
            count += notes.length;
        }
        return count;
    }

    public getAllNotes(): Map<string, Note[]> {
        return new Map(this.notes);
    }

    public getFilesWithNotes(): string[] {
        return Array.from(this.notes.keys());
    }

    public getNotesForFile(fileUri: vscode.Uri): Note[] {
        const relativePath = getRelativePath(fileUri.fsPath, this.workspaceRoot);
        return this.notes.get(normalizeFilePath(relativePath)) || [];
    }

    // Returns the actual internal array reference — used by LineTracker to mutate in place
    public getNotesForFileInternal(fileUri: vscode.Uri): Note[] | undefined {
        const relativePath = getRelativePath(fileUri.fsPath, this.workspaceRoot);
        return this.notes.get(normalizeFilePath(relativePath));
    }

    public save(): void {
        this.saveDebounced();
    }

    private async saveNow(): Promise<void> {
        try {
            const data: NotesData = {};
            for (const [filePath, notes] of this.notes.entries()) {
                if (notes.length > 0) {
                    data[filePath] = notes;
                }
            }

            const content = JSON.stringify(data, null, 2);
            this.isSelfSaving = true;
            await fs.promises.writeFile(this.notesFilePath, content, 'utf-8');
            // Small delay to let the file watcher fire before resetting the flag
            setTimeout(() => { this.isSelfSaving = false; }, 200);
            this.notifyChange();
        } catch (error) {
            this.isSelfSaving = false;
            console.error('Review Notes: Failed to save notes:', error);
            vscode.window.showErrorMessage('Review Notes: Failed to save notes file');
        }
    }

    public getNoteById(noteId: string): { note: Note; filePath: string } | undefined {
        for (const [filePath, notes] of this.notes.entries()) {
            const note = notes.find(n => n.id === noteId);
            if (note) {
                return { note, filePath };
            }
        }
        return undefined;
    }

    public addNote(fileUri: vscode.Uri, note: Note): void {
        const relativePath = normalizeFilePath(getRelativePath(fileUri.fsPath, this.workspaceRoot));
        const fileNotes = this.notes.get(relativePath) || [];
        fileNotes.push(note);
        this.notes.set(relativePath, fileNotes);
        this.save();
    }

    public updateNote(fileUri: vscode.Uri, noteId: string, newText: string): void {
        const relativePath = normalizeFilePath(getRelativePath(fileUri.fsPath, this.workspaceRoot));
        const fileNotes = this.notes.get(relativePath);
        if (fileNotes) {
            const note = fileNotes.find(n => n.id === noteId);
            if (note) {
                note.text = newText;
                note.timestamp = Date.now();
                this.save();
            }
        }
    }

    public updateNotePriority(noteId: string, priority: Priority): void {
        const result = this.getNoteById(noteId);
        if (result) {
            result.note.priority = priority;
            result.note.timestamp = Date.now();
            this.save();
        }
    }

    public updateNoteCategory(noteId: string, category: Category): void {
        const result = this.getNoteById(noteId);
        if (result) {
            result.note.category = category;
            result.note.timestamp = Date.now();
            this.save();
        }
    }

    public updateNoteStatus(noteId: string, status: NoteStatus): void {
        const result = this.getNoteById(noteId);
        if (result) {
            result.note.status = status;
            result.note.timestamp = Date.now();
            this.save();
        }
    }

    public deleteNote(fileUri: vscode.Uri, noteId: string): void {
        const relativePath = normalizeFilePath(getRelativePath(fileUri.fsPath, this.workspaceRoot));
        const fileNotes = this.notes.get(relativePath);
        if (fileNotes) {
            const index = fileNotes.findIndex(n => n.id === noteId);
            if (index > -1) {
                fileNotes.splice(index, 1);
                if (fileNotes.length === 0) {
                    this.notes.delete(relativePath);
                }
                this.save();
            }
        }
    }

    public watchFile(onExternalChange: () => void): vscode.Disposable {
        const pattern = new vscode.RelativePattern(this.workspaceRoot, NOTES_FILENAME);
        this.fileWatcher = vscode.workspace.createFileSystemWatcher(pattern);

        this.fileWatcher.onDidChange(() => {
            if (this.isSelfSaving) {
                return;
            }
            this.load().then(() => {
                this.notifyChange();
                onExternalChange();
            });
        });

        return this.fileWatcher;
    }

    public dispose(): void {
        this.fileWatcher?.dispose();
    }
}
