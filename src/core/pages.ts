import { fail } from './errors';
import { limits } from './validation';

export function parsePages(value: string, count: number): number[] {
  if (!Number.isSafeInteger(count) || count < 1 || count > limits.pages || value.length > 2500) fail('pages');
  const result = new Set<number>();
  for (const token of value.replaceAll('，', ',').split(',')) {
    const match = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(token.trim());
    if (!match) fail('pages');
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end < start || end > count) fail('pages');
    for (let page = start; page <= end; page++) result.add(page - 1);
  }
  return [...result];
}

export type PageEdit = { index: number; turn: 0 | 90 | 180 | 270 };

export function validateEdits(edits: readonly PageEdit[], count: number) {
  if (!edits.length || edits.length > count || new Set(edits.map(edit => edit.index)).size !== edits.length ||
    edits.some(({ index, turn }) => !Number.isInteger(index) || index < 0 || index >= count ||
      ![0, 90, 180, 270].includes(turn))) fail('pages');
}
