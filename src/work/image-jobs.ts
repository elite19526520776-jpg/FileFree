import { fail } from '../core/errors';
import { processImage } from '../core/image';
import { stem } from '../core/names';
import { limits, validateBatch } from '../core/validation';
import type { Job, Output } from './protocol';

async function thumbnail(file: Blob, signal?: AbortSignal) {
  for (const format of ['image/webp', 'image/png'] as const) {
    try {
      const result = await processImage(file, { format }, true, signal);
      if (result.blob.size <= 512 * 1024) return result.blob;
    } catch {
      signal?.throwIfAborted();
    }
  }
}

export async function previewImage(file: File, signal?: AbortSignal) {
  const result = await processImage(file, { format: 'image/png' }, true, signal);
  return { blob: result.blob, format: result.sourceFormat };
}

export async function processImages(job: Extract<Job, { kind: 'image' }>,
  progress?: (done: number, total: number) => void, signal?: AbortSignal) {
  validateBatch(job.files);
  const outputs: Output[] = [];
  let total = 0;
  for (const [index, file] of job.files.entries()) {
    const { blob, format, targetMet, width, height, originalBytes } = await processImage(file, job.options, false, signal);
    total += blob.size;
    if (total > limits.outputBytes) fail('size');
    const suffix = format === 'image/jpeg' ? 'jpg' : format.slice(6);
    const before = job.options.regions?.length ? undefined : await thumbnail(file, signal);
    const after = Math.max(width, height) <= 700 ? blob : await thumbnail(blob, signal);
    outputs.push({
      name: stem(file.name) + '-filefree.' + suffix, blob, before, after, width, height, originalBytes,
      targetMet: job.options.targetBytes === undefined ? undefined : targetMet,
    });
    progress?.(index + 1, job.files.length);
  }
  return outputs;
}
