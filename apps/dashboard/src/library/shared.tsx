import { LIBRARY_CATEGORIES, LIBRARY_CATEGORY_LABELS, type LibraryCategory, type LibraryItem } from '@sbos/types';

export const CATEGORIES = LIBRARY_CATEGORIES;
export const categoryLabel = (c: LibraryCategory) => LIBRARY_CATEGORY_LABELS[c];

export const TYPE_FILTERS = [
  { id: '', label: 'alle soorten' },
  { id: 'pdf', label: 'PDF' },
  { id: 'text', label: 'tekst en documenten' },
  { id: 'image', label: 'afbeeldingen' },
  { id: 'other', label: 'overig' },
] as const;

export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function readability(item: LibraryItem): string {
  if (!item.text.readable) return 'geen tekst gelezen';
  const m = item.text.method === 'pdf' ? 'PDF' : item.text.method === 'docx' ? 'Word' : item.text.method === 'html' ? 'HTML' : 'tekst';
  return `${m}, ${item.text.chars.toLocaleString('nl-NL')} tekens gelezen`;
}

export const parseTags = (s: string) => [...new Set(s.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 30);
