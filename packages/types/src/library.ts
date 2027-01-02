import type { DataOrigin } from './origin';
import type { BrainEntity, FileRecord } from './entities';

export const LIBRARY_CATEGORIES = ['inbox', 'knowledge', 'brand', 'content', 'projects', 'trading', 'archive'] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

export const LIBRARY_CATEGORY_LABELS: Record<LibraryCategory, string> = {
  inbox: 'Inbox',
  knowledge: 'Knowledge',
  brand: 'Brand',
  content: 'Content',
  projects: 'Projects',
  trading: 'Trading',
  archive: 'Archive',
};

/** The text read from a file, kept apart from the file itself. */
export interface FileText {
  /** The file id. */
  id: string;
  entityId: string;
  text: string;
  method: 'text' | 'html' | 'pdf' | 'docx' | 'none';
  note?: string;
}

export interface LibrarySummary {
  text: string;
  /** Short facts worth keeping; you choose which to save as memory. */
  keyFacts: string[];
  origin: Extract<DataOrigin, 'model' | 'demo'>;
  model?: string;
  at: string;
}

/** A file in the library: its record, the file, and whether its text could be read. */
export interface LibraryItem {
  entity: BrainEntity;
  category: LibraryCategory;
  file?: FileRecord;
  text: { readable: boolean; chars: number; method: FileText['method']; note?: string };
  summary?: LibrarySummary;
  /** Search hit: where the words were found. */
  snippet?: string;
}

/** One piece of your own data an answer was based on. */
export interface LibrarySource {
  /** The number the answer cites, as [1]. */
  n: number;
  kind: 'file' | 'memory';
  entityId: string;
  fileId?: string;
  fileName?: string;
  title: string;
  category?: LibraryCategory;
  excerpt: string;
}

export interface LibraryAnswer {
  question: string;
  answer: string;
  /** False when the answer is not in your files: then it says so, and nothing is made up. */
  found: boolean;
  /** Sources the answer cites. */
  sources: LibrarySource[];
  /** Everything that went to the model (may be more than what was cited). */
  sent: LibrarySource[];
  /** memory: answered without a model (nothing found, so nothing was sent). */
  origin: Extract<DataOrigin, 'model' | 'demo' | 'memory'>;
  model?: string;
}
