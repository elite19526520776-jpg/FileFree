import { FileFreeError } from '../core/errors';
import type { Job, JobResult, Reply } from './protocol';

export function runJob<T extends Job>(
  job: T, signal: AbortSignal, onProgress?: (done: number, total: number) => void,
): Promise<JobResult<T>> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const worker = new Worker(new URL('./file.worker.ts', import.meta.url), { type: 'module' });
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
