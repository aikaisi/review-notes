import * as vscode from 'vscode';
import { Priority, Category, GroupMode } from './utils';

const SECTION = 'reviewNotes';

export interface ReviewNotesConfig {
    defaultAuthor: string;
    defaultPriority: Priority;
    defaultCategory: Category;
    confirmDelete: boolean;
    showStatusBar: boolean;
    treeGroupBy: GroupMode;
    showResolvedNotes: boolean;
    lineTracking: boolean;
}

export function getConfig(): ReviewNotesConfig {
    const config = vscode.workspace.getConfiguration(SECTION);
    return {
        defaultAuthor: config.get<string>('defaultAuthor', ''),
        defaultPriority: config.get<Priority>('defaultPriority', 'medium'),
        defaultCategory: config.get<Category>('defaultCategory', 'note'),
        confirmDelete: config.get<boolean>('confirmDelete', true),
        showStatusBar: config.get<boolean>('showStatusBar', true),
        treeGroupBy: config.get<GroupMode>('treeGroupBy', 'file'),
        showResolvedNotes: config.get<boolean>('showResolvedNotes', true),
        lineTracking: config.get<boolean>('lineTracking', true),
    };
}

export function onConfigChange(callback: () => void): vscode.Disposable {
    return vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(SECTION)) {
            callback();
        }
    });
}
