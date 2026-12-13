import type { OcrLine } from '../../core/scan/scan';
import type { StudioPage } from './types';

// A line can be corrected, but splitting or merging lines loses their geometry.
export function positionedText(page: StudioPage): OcrLine[] | undefined {
  const result = page.transcript;
  if (!result?.lines || result.edits !== page.edits) return;
  if (!result.text.trim()) return [];
  const parts = result.text.split(/\r?\n/);
  if (parts.length !== result.lines.length) return;
  return result.lines.map((line, index) => ({ ...line, text: parts[index]! }))
    .filter(line => line.text.trim());
}
