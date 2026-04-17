import * as path from 'path';
import * as os from 'os';

export type Priority = 'high' | 'medium' | 'low';
export type Category = 'todo' | 'bug' | 'question' | 'idea' | 'note';
export type NoteStatus = 'open' | 'resolved';
export type GroupMode = 'file' | 'category' | 'priority' | 'status';

export const PRIORITY_CONFIG: Record<Priority, { icon: string; label: string; color: string; order: number }> = {
    high: { icon: '🔴', label: 'High', color: '#f44336', order: 0 },
    medium: { icon: '🟡', label: 'Medium', color: '#ff9800', order: 1 },
    low: { icon: '🟢', label: 'Low', color: '#4caf50', order: 2 },
};

export const CATEGORY_CONFIG: Record<Category, { icon: string; label: string }> = {
    todo: { icon: '📋', label: 'TODO' },
    bug: { icon: '🐛', label: 'BUG' },
    question: { icon: '❓', label: 'QUESTION' },
    idea: { icon: '💡', label: 'IDEA' },
    note: { icon: '📝', label: 'NOTE' },
};

export const STATUS_CONFIG: Record<NoteStatus, { icon: string; label: string }> = {
    open: { icon: '○', label: 'Open' },
    resolved: { icon: '✓', label: 'Resolved' },
};

export interface Note {
    id: string;
    line: number;
    text: string;
    timestamp: number;
    author: string;
    priority: Priority;
    category: Category;
    status: NoteStatus;
}

export interface FilterState {
    categories?: Category[];
    priorities?: Priority[];
    statuses?: NoteStatus[];
    textSearch?: string;
}

export function createNote(
    line: number,
    text: string,
    author: string,
    priority: Priority = 'medium',
    category: Category = 'note'
): Note {
    return {
        id: generateId(),
        line,
        text,
        timestamp: Date.now(),
        author: author || getCurrentUser(),
        priority,
        category,
        status: 'open',
    };
}

export function migrateNote(note: Partial<Note> & { id: string; line: number; text: string }): Note {
    return {
        id: note.id,
        line: note.line,
        text: note.text,
        timestamp: note.timestamp ?? Date.now(),
        author: note.author ?? 'Unknown',
        priority: note.priority ?? 'medium',
        category: note.category ?? 'note',
        status: note.status ?? 'open',
    };
}

export function matchesFilter(note: Note, filter: FilterState): boolean {
    if (filter.categories && filter.categories.length > 0 && !filter.categories.includes(note.category)) {
        return false;
    }
    if (filter.priorities && filter.priorities.length > 0 && !filter.priorities.includes(note.priority)) {
        return false;
    }
    if (filter.statuses && filter.statuses.length > 0 && !filter.statuses.includes(note.status)) {
        return false;
    }
    if (filter.textSearch) {
        const search = filter.textSearch.toLowerCase();
        if (!note.text.toLowerCase().includes(search) && !note.author.toLowerCase().includes(search)) {
            return false;
        }
    }
    return true;
}

/**
 * Normalize file path separators for cross-platform compatibility
 */
export function normalizeFilePath(filePath: string): string {
    return filePath.replace(/\\/g, '/');
}

/**
 * Get relative path from workspace root
 */
export function getRelativePath(absolutePath: string, workspaceRoot: string): string {
    const normalized = normalizeFilePath(path.relative(workspaceRoot, absolutePath));
    return normalized.startsWith('.') ? normalized : `./${normalized}`;
}

/**
 * Get absolute path from workspace root and relative path
 */
export function getAbsolutePath(relativePath: string, workspaceRoot: string): string {
    return path.resolve(workspaceRoot, relativePath);
}

/**
 * Debounce function to delay execution
 */
export function debounce<T extends (...args: any[]) => any>(
    fn: T,
    delay: number
): (...args: Parameters<T>) => void {
    let timeoutId: NodeJS.Timeout | undefined;

    return (...args: Parameters<T>) => {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }

        timeoutId = setTimeout(() => {
            fn(...args);
        }, delay);
    };
}

/**
 * Generate a unique ID for notes
 */
export function generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

/**
 * Get current OS username for author field
 */
export function getCurrentUser(): string {
    return os.userInfo().username || 'Unknown';
}

export function formatNoteAsMarkdown(note: Note): string {
    return note.text;
}
