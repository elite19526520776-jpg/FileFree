import { FileFreeError } from '../core/errors';
import type { Job, JobResult, Output, Reply, WorkerJob } from './protocol';

async function runWorker<T extends WorkerJob>(
  job: T, signal: AbortSignal, onProgress?: (done: number, total: number) => void,
): Promise<JobResult<T>> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    let worker: Worker;
    try { worker = new Worker(new URL('./file.worker.ts', import.meta.url), { type: 'module' }); }
    catch { reject(new FileFreeError('unsupported')); return; }
    const close = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => { close(); reject(signal.reason); };
    const timer = setTimeout(() => { close(); reject(new FileFreeError('timeout')); }, 120_000);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = (event: MessageEvent<Reply>) => {
      const message = event.data;
      if (message.kind === 'progress') {
        onProgress?.(message.done, message.total);
        return;
      }
      close();
      if (message.kind === 'done') resolve(message.value as JobResult<T>);
      else reject(new FileFreeError(message.code));
    };
    worker.onerror = event => { event.preventDefault(); close(); reject(new FileFreeError('unsupported')); };
    worker.onmessageerror = () => { close(); reject(new FileFreeError('unknown')); };
    try { worker.postMessage(job); } catch (error) { close(); reject(error); }
  });
}

export async function runJob<T extends Job>(
  job: T, signal: AbortSignal, progress?: (done: number, total: number) => void,
): Promise<JobResult<T>> {
  if (job.kind === 'workflow') {
    const { runWorkflow } = await import('./workflow');
    return await runWorkflow(job, signal, progress) as JobResult<T>;
  }
  if (job.kind === 'cardSheet') {
    if (job.pages.length !== 2) throw new FileFreeError('settings');
    const sides = await runJob({ kind: 'scanExport', pages: job.pages,
      options: { format: 'image/jpeg', quality: .98, paper: 'original' } }, signal, done => progress?.(done, 3));
    signal.throwIfAborted();
    const { cardSheet } = await import('../core/scan/card');
    const result = await cardSheet(sides.map(side => side.blob), job.watermark, job.quality, job.targetBytes, signal);
    progress?.(3, 3);
    return result as JobResult<T>;
  }
  if (job.kind === 'pdfImage') {
    const { pdfToImages } = await import('../core/pdf-images');
    try {
      return await pdfToImages(job.file, job.range, job.format, job.edge, signal, progress) as JobResult<T>;
    } catch (error) {
      if (error instanceof FileFreeError || signal.aborted) throw error;
      throw new FileFreeError(navigator.onLine ? 'pdf' : 'pdfAssets');
    }
  }
  try {
    return await runWorker(job, signal, progress) as JobResult<T>;
  } catch (error) {
    signal.throwIfAborted();
    if (!(error instanceof FileFreeError) || !['unsupported', 'encode'].includes(error.code)) throw error;
    if (job.kind === 'scanEdges' || job.kind === 'scanImport' || job.kind === 'scanPreview' || job.kind === 'scanExport') {
      const { runScan } = await import('./scan-jobs');
      return await runScan(job, progress, signal) as JobResult<T>;
    }
    if (job.kind === 'preview' || job.kind === 'image') {
      const { previewImage, processImages } = await import('./image-jobs');
      const result = job.kind === 'preview' ? await previewImage(job.file, signal) : await processImages(job, progress, signal);
      return result as JobResult<T>;
    }
    if (job.kind === 'zip') {
      const { zipFiles } = await import('../core/names');
      if (job.enforceInputLimits) {
        const { validateBatch } = await import('../core/validation');
        validateBatch(job.files.map(file => file.blob));
      }
      const blob = await zipFiles(job.files, signal);
      const outputs: Output[] = [{ name: 'filefree.zip', blob }];
      return outputs as JobResult<T>;
    }
    if (job.kind === 'photoPdf') {
      const { imagesToPdf } = await import('../core/pdf');
      const blob = await imagesToPdf(job.files, progress, signal);
      const outputs: Output[] = [{ name: 'images.pdf', blob }];
      return outputs as JobResult<T>;
    }
    throw error;
  }
}
