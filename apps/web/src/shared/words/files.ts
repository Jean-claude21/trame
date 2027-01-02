import type { FileItem } from '@/shared/data/shapes.ts';

/** The files a value points to, those still known. */
export function filesOf(value: unknown, known: FileItem[]): FileItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((r) => {
    const id = typeof r === 'string' ? r : (r as { file?: string }).file;
    return known.filter((f) => f.id === id);
  });
}
