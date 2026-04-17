import * as vscode from 'vscode';
import * as path from 'path';
import {
    Note,
    Priority,
    Category,
    NoteStatus,
    GroupMode,
    FilterState,
    PRIORITY_CONFIG,
    CATEGORY_CONFIG,
    STATUS_CONFIG,
    matchesFilter,
    getAbsolutePath,
} from './utils';
import { NoteStorage } from './noteStorage';
import { getConfig } from './config';

class GroupTreeItem extends vscode.TreeItem {
    constructor(
        public readonly groupKey: string,
        label: string,
        public readonly noteEntries: { note: Note; filePath: string }[],
        public readonly workspaceRoot: string,
        icon: vscode.ThemeIcon
    ) {
        super(label, vscode.TreeItemCollapsibleState.Expanded);
        this.description = `${noteEntries.length}`;
        this.iconPath = icon;
        this.contextValue = 'noteGroup';
    }
}

class FileTreeItem extends vscode.TreeItem {
    constructor(
        public readonly filePath: string,
        public readonly notes: Note[],
        public readonly workspaceRoot: string
    ) {
        super(path.basename(filePath), vscode.TreeItemCollapsibleState.Expanded);
        this.description = `${notes.length}`;
        this.tooltip = filePath;
        this.contextValue = 'noteFile';
        this.resourceUri = vscode.Uri.file(getAbsolutePath(filePath, workspaceRoot));
    }
}

class NoteTreeItem extends vscode.TreeItem {
    constructor(
        public readonly note: Note,
        public readonly filePath: string,
        public readonly workspaceRoot: string,
        showFilePath: boolean
    ) {
        const categoryConfig = CATEGORY_CONFIG[note.category];
        const priorityConfig = PRIORITY_CONFIG[note.priority];

        const displayText = note.text.length > 60
            ? note.text.substring(0, 60) + '…'
            : note.text;

        const resolvedPrefix = note.status === 'resolved' ? '✓ ' : '';
        super(`${resolvedPrefix}${displayText}`, vscode.TreeItemCollapsibleState.None);

        if (showFilePath) {
            this.description = `${path.basename(filePath)}:${note.line + 1} ${priorityConfig.icon}`;
        } else {
            this.description = `L${note.line + 1} ${priorityConfig.icon}`;
        }

        this.tooltip = new vscode.MarkdownString(
            `**${categoryConfig.icon} ${categoryConfig.label}** · ${priorityConfig.icon} ${priorityConfig.label} · ${STATUS_CONFIG[note.status].label}\n\n${note.text}\n\n*${note.author} · ${new Date(note.timestamp).toLocaleString()}*`
        );
        this.contextValue = note.status === 'resolved' ? 'noteResolved' : 'note';

        this.command = {
            command: 'reviewNotes.goToNote',
            title: 'Go to Note',
            arguments: [this.note, this.filePath, this.workspaceRoot]
        };

        this.iconPath = this.getIcon();
    }

    private getIcon(): vscode.ThemeIcon {
        if (this.note.status === 'resolved') {
            return new vscode.ThemeIcon('pass', new vscode.ThemeColor('testing.iconPassed'));
        }
        switch (this.note.category) {
            case 'todo': return new vscode.ThemeIcon('checklist');
            case 'bug': return new vscode.ThemeIcon('bug');
            case 'question': return new vscode.ThemeIcon('question');
            case 'idea': return new vscode.ThemeIcon('lightbulb');
            default: return new vscode.ThemeIcon('note');
        }
    }
}

type TreeItem = GroupTreeItem | FileTreeItem | NoteTreeItem;

export class NotesTreeProvider implements vscode.TreeDataProvider<TreeItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<TreeItem | undefined | null | void>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    private storage: NoteStorage;
    private groupMode: GroupMode;
    private filter: FilterState = {};
    private changeDisposable: vscode.Disposable;

    constructor(storage: NoteStorage) {
        this.storage = storage;
        this.groupMode = getConfig().treeGroupBy;
        this.changeDisposable = this.storage.onDidChange(() => this.refresh());
    }

    public updateStorage(newStorage: NoteStorage): void {
        this.changeDisposable.dispose();
        this.storage = newStorage;
        this.changeDisposable = this.storage.onDidChange(() => this.refresh());
        this.refresh();
    }

    public setGroupMode(mode: GroupMode): void {
        this.groupMode = mode;
        this.refresh();
    }

    public getGroupMode(): GroupMode {
        return this.groupMode;
    }

    public setFilter(filter: FilterState): void {
        this.filter = filter;
        this.refresh();
    }

    public getFilter(): FilterState {
        return this.filter;
    }

    public clearFilter(): void {
        this.filter = {};
        this.refresh();
    }

    public hasActiveFilter(): boolean {
        return !!(
            (this.filter.categories && this.filter.categories.length > 0) ||
            (this.filter.priorities && this.filter.priorities.length > 0) ||
            (this.filter.statuses && this.filter.statuses.length > 0) ||
            this.filter.textSearch
        );
    }

    public refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: TreeItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: TreeItem): Thenable<TreeItem[]> {
        if (!element) {
            return Promise.resolve(this.getRootItems());
        }
        if (element instanceof GroupTreeItem) {
            return Promise.resolve(this.getGroupChildren(element));
        }
        if (element instanceof FileTreeItem) {
            return Promise.resolve(this.getFileChildren(element));
        }
        return Promise.resolve([]);
    }

    private getAllFilteredNotes(): { note: Note; filePath: string }[] {
        const allNotes = this.storage.getAllNotes();
        const config = getConfig();
        const entries: { note: Note; filePath: string }[] = [];

        for (const [filePath, notes] of allNotes.entries()) {
            for (const note of notes) {
                if (!config.showResolvedNotes && note.status === 'resolved') continue;
                if (this.hasActiveFilter() && !matchesFilter(note, this.filter)) continue;
                entries.push({ note, filePath });
            }
        }

        return entries;
    }

    private getRootItems(): TreeItem[] {
        switch (this.groupMode) {
            case 'file': return this.getFileGroupedItems();
            case 'category': return this.getCategoryGroupedItems();
            case 'priority': return this.getPriorityGroupedItems();
            case 'status': return this.getStatusGroupedItems();
            default: return this.getFileGroupedItems();
        }
    }

    private getFileGroupedItems(): FileTreeItem[] {
        const allNotes = this.storage.getAllNotes();
        const config = getConfig();
        const items: FileTreeItem[] = [];

        for (const [filePath, notes] of allNotes.entries()) {
            const filtered = notes.filter(n => {
                if (!config.showResolvedNotes && n.status === 'resolved') return false;
                if (this.hasActiveFilter() && !matchesFilter(n, this.filter)) return false;
                return true;
            });
            if (filtered.length > 0) {
                items.push(new FileTreeItem(filePath, filtered, this.storage.getWorkspaceRoot()));
            }
        }

        items.sort((a, b) => a.filePath.localeCompare(b.filePath));
        return items;
    }

    private getCategoryGroupedItems(): GroupTreeItem[] {
        const entries = this.getAllFilteredNotes();
        const groups = new Map<Category, { note: Note; filePath: string }[]>();

        for (const entry of entries) {
            const list = groups.get(entry.note.category) || [];
            list.push(entry);
            groups.set(entry.note.category, list);
        }

        const order: Category[] = ['todo', 'bug', 'question', 'idea', 'note'];
        const items: GroupTreeItem[] = [];
        for (const cat of order) {
            const list = groups.get(cat);
            if (list && list.length > 0) {
                const cfg = CATEGORY_CONFIG[cat];
                items.push(new GroupTreeItem(
                    cat,
                    `${cfg.icon} ${cfg.label}`,
                    list,
                    this.storage.getWorkspaceRoot(),
                    this.getCategoryThemeIcon(cat)
                ));
            }
        }
        return items;
    }

    private getPriorityGroupedItems(): GroupTreeItem[] {
        const entries = this.getAllFilteredNotes();
        const groups = new Map<Priority, { note: Note; filePath: string }[]>();

        for (const entry of entries) {
            const list = groups.get(entry.note.priority) || [];
            list.push(entry);
            groups.set(entry.note.priority, list);
        }

        const order: Priority[] = ['high', 'medium', 'low'];
        const items: GroupTreeItem[] = [];
        for (const pri of order) {
            const list = groups.get(pri);
            if (list && list.length > 0) {
                const cfg = PRIORITY_CONFIG[pri];
                items.push(new GroupTreeItem(
                    pri,
                    `${cfg.icon} ${cfg.label}`,
                    list,
                    this.storage.getWorkspaceRoot(),
                    new vscode.ThemeIcon('circle-filled')
                ));
            }
        }
        return items;
    }

    private getStatusGroupedItems(): GroupTreeItem[] {
        const entries = this.getAllFilteredNotes();
        const groups = new Map<NoteStatus, { note: Note; filePath: string }[]>();

        for (const entry of entries) {
            const list = groups.get(entry.note.status) || [];
            list.push(entry);
            groups.set(entry.note.status, list);
        }

        const order: NoteStatus[] = ['open', 'resolved'];
        const items: GroupTreeItem[] = [];
        for (const status of order) {
            const list = groups.get(status);
            if (list && list.length > 0) {
                const cfg = STATUS_CONFIG[status];
                const icon = status === 'resolved'
                    ? new vscode.ThemeIcon('pass', new vscode.ThemeColor('testing.iconPassed'))
                    : new vscode.ThemeIcon('circle-outline');
                items.push(new GroupTreeItem(
                    status,
                    `${cfg.icon} ${cfg.label}`,
                    list,
                    this.storage.getWorkspaceRoot(),
                    icon
                ));
            }
        }
        return items;
    }

    private getGroupChildren(group: GroupTreeItem): NoteTreeItem[] {
        return group.noteEntries
            .sort((a, b) => a.filePath.localeCompare(b.filePath) || a.note.line - b.note.line)
            .map(e => new NoteTreeItem(e.note, e.filePath, group.workspaceRoot, true));
    }

    private getFileChildren(fileItem: FileTreeItem): NoteTreeItem[] {
        return fileItem.notes
            .sort((a, b) => a.line - b.line)
            .map(note => new NoteTreeItem(note, fileItem.filePath, fileItem.workspaceRoot, false));
    }

    private getCategoryThemeIcon(category: Category): vscode.ThemeIcon {
        switch (category) {
            case 'todo': return new vscode.ThemeIcon('checklist');
            case 'bug': return new vscode.ThemeIcon('bug');
            case 'question': return new vscode.ThemeIcon('question');
            case 'idea': return new vscode.ThemeIcon('lightbulb');
            default: return new vscode.ThemeIcon('note');
        }
    }

    public dispose(): void {
        this.changeDisposable.dispose();
        this._onDidChangeTreeData.dispose();
    }
}

export function registerTreeViewCommands(
    context: vscode.ExtensionContext,
    storage: NoteStorage,
    provider: { expandThreadForNote: (uri: vscode.Uri, noteId: string) => void },
    treeProvider: NotesTreeProvider
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'reviewNotes.goToNote',
            async (note: Note, filePath: string, workspaceRoot: string) => {
                const absolutePath = getAbsolutePath(filePath, workspaceRoot);
                const uri = vscode.Uri.file(absolutePath);
                try {
                    const document = await vscode.workspace.openTextDocument(uri);
                    const editor = await vscode.window.showTextDocument(document);
                    const position = new vscode.Position(note.line, 0);
                    editor.selection = new vscode.Selection(position, position);
                    editor.revealRange(
                        new vscode.Range(position, position),
                        vscode.TextEditorRevealType.InCenter
                    );
                    provider.expandThreadForNote(uri, note.id);
                } catch {
                    vscode.window.showErrorMessage(`Could not open file: ${filePath}`);
                }
            }
        ),

        vscode.commands.registerCommand(
            'reviewNotes.deleteNoteFromTree',
            async (treeItem: NoteTreeItem) => {
                const config = getConfig();
                if (config.confirmDelete) {
                    const answer = await vscode.window.showWarningMessage(
                        'Delete this review note?', { modal: false }, 'Delete', 'Cancel'
                    );
                    if (answer !== 'Delete') return;
                }
                const uri = vscode.Uri.file(getAbsolutePath(treeItem.filePath, treeItem.workspaceRoot));
                storage.deleteNote(uri, treeItem.note.id);
            }
        ),

        vscode.commands.registerCommand(
            'reviewNotes.resolveNoteFromTree',
            (treeItem: NoteTreeItem) => {
                storage.updateNoteStatus(treeItem.note.id, 'resolved');
            }
        ),

        vscode.commands.registerCommand(
            'reviewNotes.unresolveNoteFromTree',
            (treeItem: NoteTreeItem) => {
                storage.updateNoteStatus(treeItem.note.id, 'open');
            }
        ),

        vscode.commands.registerCommand('reviewNotes.groupByFile', () => {
            treeProvider.setGroupMode('file');
        }),
        vscode.commands.registerCommand('reviewNotes.groupByCategory', () => {
            treeProvider.setGroupMode('category');
        }),
        vscode.commands.registerCommand('reviewNotes.groupByPriority', () => {
            treeProvider.setGroupMode('priority');
        }),
        vscode.commands.registerCommand('reviewNotes.groupByStatus', () => {
            treeProvider.setGroupMode('status');
        }),

        vscode.commands.registerCommand('reviewNotes.switchGroupBy', async () => {
            const current = treeProvider.getGroupMode();
            interface GroupOption extends vscode.QuickPickItem { mode: GroupMode }
            const options: GroupOption[] = [
                { label: '$(file) By File', description: current === 'file' ? '$(check) Active' : '', mode: 'file' },
                { label: '$(tag) By Category', description: current === 'category' ? '$(check) Active' : '', mode: 'category' },
                { label: '$(flame) By Priority', description: current === 'priority' ? '$(check) Active' : '', mode: 'priority' },
                { label: '$(filter) By Status', description: current === 'status' ? '$(check) Active' : '', mode: 'status' },
            ];
            const picked = await vscode.window.showQuickPick(options, {
                placeHolder: 'Group notes by…',
            });
            if (picked) {
                treeProvider.setGroupMode(picked.mode);
            }
        }),

        vscode.commands.registerCommand('reviewNotes.filterNotes', async () => {
            interface FilterTypeOption extends vscode.QuickPickItem { filterType: string }
            const filterType = await vscode.window.showQuickPick<FilterTypeOption>([
                { label: '$(tag) By Category', filterType: 'category' },
                { label: '$(flame) By Priority', filterType: 'priority' },
                { label: '$(filter) By Status', filterType: 'status' },
                { label: '$(search) By Text', filterType: 'text' },
            ], { placeHolder: 'Filter notes by…' });

            if (!filterType) return;

            const current = treeProvider.getFilter();

            if (filterType.filterType === 'text') {
                const text = await vscode.window.showInputBox({
                    placeHolder: 'Search text…',
                    value: current.textSearch || '',
                });
                if (text !== undefined) {
                    treeProvider.setFilter({ ...current, textSearch: text || undefined });
                }
                return;
            }

            if (filterType.filterType === 'category') {
                const items = (['todo', 'bug', 'question', 'idea', 'note'] as Category[]).map(cat => ({
                    label: `${CATEGORY_CONFIG[cat].icon} ${CATEGORY_CONFIG[cat].label}`,
                    picked: current.categories ? current.categories.includes(cat) : false,
                    category: cat,
                }));
                const picked = await vscode.window.showQuickPick(items, {
                    placeHolder: 'Select categories to show',
                    canPickMany: true,
                });
                if (picked) {
                    treeProvider.setFilter({
                        ...current,
                        categories: picked.length > 0 ? picked.map(p => p.category) : undefined,
                    });
                }
            }

            if (filterType.filterType === 'priority') {
                const items = (['high', 'medium', 'low'] as Priority[]).map(pri => ({
                    label: `${PRIORITY_CONFIG[pri].icon} ${PRIORITY_CONFIG[pri].label}`,
                    picked: current.priorities ? current.priorities.includes(pri) : false,
                    priority: pri,
                }));
                const picked = await vscode.window.showQuickPick(items, {
                    placeHolder: 'Select priorities to show',
                    canPickMany: true,
                });
                if (picked) {
                    treeProvider.setFilter({
                        ...current,
                        priorities: picked.length > 0 ? picked.map(p => p.priority) : undefined,
                    });
                }
            }

            if (filterType.filterType === 'status') {
                const items = (['open', 'resolved'] as NoteStatus[]).map(s => ({
                    label: `${STATUS_CONFIG[s].icon} ${STATUS_CONFIG[s].label}`,
                    picked: current.statuses ? current.statuses.includes(s) : false,
                    status: s,
                }));
                const picked = await vscode.window.showQuickPick(items, {
                    placeHolder: 'Select statuses to show',
                    canPickMany: true,
                });
                if (picked) {
                    treeProvider.setFilter({
                        ...current,
                        statuses: picked.length > 0 ? picked.map(p => p.status) : undefined,
                    });
                }
            }
        }),

        vscode.commands.registerCommand('reviewNotes.clearFilter', () => {
            treeProvider.clearFilter();
            vscode.window.showInformationMessage('Review Notes: Filters cleared');
        }),
    );
}
