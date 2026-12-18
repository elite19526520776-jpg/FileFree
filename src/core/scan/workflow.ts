import type { OcrLanguage } from '../../ocr';
import { fail } from '../errors';
import { filters } from './enhance';
import type { Filter } from './enhance';
import type { ScanOptions, ScanSource } from './scan';
import { checkScanBatch } from './scan';

export const destinations = ['pdf', 'searchable', 'jpeg', 'png', 'card'] as const;
export type Workflow = {
  output: typeof destinations[number];
  filter: 'keep' | Filter;
  paper: ScanOptions['paper'];
  language: OcrLanguage;
  quality: number;
  targetKB: number | null;
};
export type Preset = { name: string; settings: Workflow };
export const presetLimit = 16;
export const templates = {
  flowStudy: { output: 'pdf', filter: 'scanShadow', paper: 'a4', language: 'mixed', quality: 95, targetKB: null },
  flowContract: { output: 'searchable', filter: 'keep', paper: 'a4', language: 'mixed', quality: 90, targetKB: null },
  flowPhoto: { output: 'jpeg', filter: 'keep', paper: 'original', language: 'mixed', quality: 88, targetKB: 200 },
  flowCard: { output: 'card', filter: 'scanOriginal', paper: 'a4', language: 'mixed', quality: 95, targetKB: null },
} as const satisfies Record<string, Workflow>;

export function validWorkflow(input: unknown): input is Workflow {
  if (!input || typeof input !== 'object') return false;
  const w = input as Workflow;
  return destinations.includes(w.output) && (w.filter === 'keep' || filters.includes(w.filter)) &&
    ['original', 'letter', 'a4', 'a5'].includes(w.paper) &&
    ['en-US', 'mixed', 'zh-Hans', 'zh-Hant'].includes(w.language) &&
    Number.isInteger(w.quality) && w.quality >= 1 && w.quality <= 100 &&
    (w.targetKB === null || (Number.isInteger(w.targetKB) && w.targetKB >= 1 && w.targetKB <= 64000));
}

// Allowlist fields on both read and write. Never serialize a job, page or OCR transcript.
export function cleanPresets(input: unknown): Preset[] {
  if (!Array.isArray(input) || input.length > presetLimit) fail('settings');
  const seen = new Set<string>();
  return input.map(item => {
    if (typeof item?.name !== 'string' || !validWorkflow(item.settings)) fail('settings');
    const name = item.name.trim();
    const key = name.toLowerCase();
    if (!name || name.length > 40 || seen.has(key)) fail('settings');
    seen.add(key);
    const { output, filter, paper, language, quality, targetKB } = item.settings;
    return { name, settings: { output, filter, paper, language, quality, targetKB } };
  });
}

export function planWorkflow(input: readonly ScanSource[], settings: Workflow, watermark = '') {
  checkScanBatch(input.map(p => p.original));
  if (!validWorkflow(settings)) fail('settings');
  const { output, filter, paper, quality, targetKB } = settings;
  if (output === 'card' && (input.length !== 2 || !watermark.trim() || watermark.length > 64)) fail('settings');
  const pages: ScanSource[] = input.map(({ original, edits, lines }) => ({
    original, edits: filter === 'keep' ? edits : { ...edits, filter },
    lines: output === 'searchable' && filter === 'keep' ? lines : undefined,
  }));
  const options: ScanOptions = {
    format: output === 'jpeg' ? 'image/jpeg' : output === 'png' ? 'image/png' : 'pdf',
    paper: output === 'card' ? 'a4' : paper, quality: quality / 100,
    targetBytes: targetKB === null ? undefined : targetKB * 1000,
    searchable: output === 'searchable',
  };
  const pending = options.searchable ? pages.filter(page => !page.lines) : [];
  return { pages, options, pending };
}
