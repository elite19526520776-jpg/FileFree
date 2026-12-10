import { detectDocument } from '../core/scan/detect';
import { exportScans, importScans, previewScan } from '../core/scan/scan';
import type { ScanJob } from './protocol';

export function runScan(job: ScanJob, progress?: (done: number, total: number) => void, signal?: AbortSignal) {
  signal?.throwIfAborted();
  switch (job.kind) {
    case 'scanEdges': return detectDocument(job.frame);
    case 'scanImport': return importScans(job.files, progress, signal);
    case 'scanPreview': return previewScan(job.page, signal);
    case 'scanExport': return exportScans(job.pages, job.options, progress, signal);
  }
}
