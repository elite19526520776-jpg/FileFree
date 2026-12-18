import type { ErrorCode } from '../core/errors';
import type { ImageOptions } from '../core/image-plan';
import type { PageEdit } from '../core/pages';
import type { ImageFormat } from '../core/validation';
import type { Quad, Raster } from '../core/scan/geometry';
import type { ScanOptions, ScanSample, ScanSource } from '../core/scan/scan';
import type { Workflow } from '../core/scan/workflow';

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
export type ScanJob =
  | { kind: 'scanEdges'; frame: Raster }
  | { kind: 'scanImport'; files: File[] }
  | { kind: 'scanPreview'; page: ScanSource }
  | { kind: 'scanExport'; pages: ScanSource[]; options: ScanOptions };

export type Job = ScanJob
  | { kind: 'workflow'; pages: ScanSource[]; settings: Workflow; watermark: string; allowedBytes: number }
  | { kind: 'cardSheet'; pages: ScanSource[]; watermark: string; quality: number; targetBytes?: number }
  | { kind: 'preview'; file: File }
  | { kind: 'image'; files: File[]; options: ImageOptions }
  | { kind: 'merge' | 'photoPdf'; files: File[] }
  | { kind: 'inspect'; file: File }
  | { kind: 'extract' | 'split'; file: File; range: string }
  | { kind: 'organize'; file: File; pages: PageEdit[] }
  | { kind: 'pdfImage'; file: File; range: string; format: 'image/jpeg' | 'image/png'; edge: number }
  | { kind: 'zip'; files: Output[]; enforceInputLimits?: boolean };
export type WorkerJob = Exclude<Job, { kind: 'pdfImage' | 'cardSheet' | 'workflow' }>;
export type JobResult<T extends Job> = T extends {kind: 'inspect'} ? number :
  T extends {kind: 'preview'} ? { blob: Blob; format: ImageFormat } :
  T extends {kind: 'scanEdges'} ? Quad | null :
  T extends {kind: 'scanImport'} ? ScanSample[] :
  T extends {kind: 'scanPreview'} ? Blob : Output[];
export type Reply =
  | { kind: 'progress'; done: number; total: number }
  | { kind: 'done'; value: JobResult<Job> }
  | { kind: 'error'; code: ErrorCode };
