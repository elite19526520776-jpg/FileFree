import type { OcrLine } from '../core/scan/scan';

export type Model = 'eng' | 'chi_sim' | 'chi_tra';
export type Request =
  | { kind: 'load'; wasm: ArrayBuffer; models: { name: Model; data: ArrayBuffer }[] }
  | { kind: 'recognize'; image: Blob };
export type Reply = { kind: 'progress'; value: number } | { kind: 'done'; lines: OcrLine[] } | { kind: 'error' };
