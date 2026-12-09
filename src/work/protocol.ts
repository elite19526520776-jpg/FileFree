import type { ErrorCode } from '../core/errors';
import type { ImageOptions } from '../core/image-plan';
import type { PageEdit } from '../core/pages';
import type { ImageFormat } from '../core/validation';

export type Output = {
  name: string;
  blob: Blob;
  before?: Blob;
  after?: Blob;
  originalBytes?: number;
  width?: number;
  height?: number;
  targetMet?: boolean;
};
export type Job =
  | { kind: 'preview'; file: File }
  | { kind: 'image'; files: File[]; options: ImageOptions }
  | { kind: 'merge' | 'photoPdf'; files: File[] }
  | { kind: 'inspect'; file: File }
  | { kind: 'extract' | 'split'; file: File; range: string }
  | { kind: 'organize'; file: File; pages: PageEdit[] }
  | { kind: 'pdfImage'; file: File; range: string; format: 'image/jpeg' | 'image/png'; edge: number }
  | { kind: 'zip'; files: Output[]; enforceInputLimits?: boolean };
export type WorkerJob = Exclude<Job, { kind: 'pdfImage' }>;
export type JobResult<T extends Job> = T extends {kind: 'inspect'} ? number :
  T extends {kind: 'preview'} ? { blob: Blob; format: ImageFormat } : Output[];
export type Reply =
  | { kind: 'progress'; done: number; total: number }
  | { kind: 'done'; value: number | { blob: Blob; format: ImageFormat } | Output[] }
  | { kind: 'error'; code: ErrorCode };
