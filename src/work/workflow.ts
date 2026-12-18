import { fail } from '../core/errors';
import { planWorkflow } from '../core/scan/workflow';
import type { Job } from './protocol';
import { openRecognizer } from './recognize';
import { runJob } from './run';

export async function runWorkflow(job: Extract<Job, { kind: 'workflow' }>, signal: AbortSignal,
  progress?: (done: number, total: number) => void) {
  signal.throwIfAborted();
  const { pages, pending, options } = planWorkflow(job.pages, job.settings, job.watermark);
  const total = pending.length + pages.length;
  if (pending.length) {
    progress?.(0, total);
    let completed = 0;
    const session = await openRecognizer(job.settings.language, job.allowedBytes, signal,
      value => progress?.(completed + value * .9, total)).catch(() => fail('scanOcrUnavailable'));
    try {
      for (const page of pending) {
        signal.throwIfAborted();
        page.lines = await session.read(page).catch(() => fail('scanOcrError'));
        progress?.(++completed, total);
      }
    } finally { session.close(); }
  }
  signal.throwIfAborted();
  if (job.settings.output === 'card') {
    return runJob({ kind: 'cardSheet', pages, watermark: job.watermark,
      quality: options.quality, targetBytes: options.targetBytes }, signal, progress);
  }
  if (options.searchable && !pages.some(page => page.lines?.length)) fail('scanOcrEmpty');
  return runJob({ kind: 'scanExport', pages, options }, signal,
    done => progress?.(pending.length + done, total));
}
