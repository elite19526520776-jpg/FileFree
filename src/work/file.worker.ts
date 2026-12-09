import { errorCode, fail } from '../core/errors';
import { processImage } from '../core/image';
import { safeName, stem, zipFiles } from '../core/names';
import { limits, validateBatch } from '../core/validation';
import type { Job, Output, Reply } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
// pdf-lib diagnostics can quote parsed values. Keep parser diagnostics inside this job.
console.warn = () => { /* Worker replies contain only localized error codes. */ };
const send = (result: Reply) => scope.postMessage(result);
const progress = (done: number, total: number) => send({ kind: 'progress', done, total });

async function thumbnail(file: Blob) {
  try {
    const result = await processImage(file, { format: 'image/webp' }, true);
    if (result.blob.size <= 512 * 1024) return result.blob;
  } catch {
    // A preview is optional. Keep the processed download available.
  }
}

async function run(job: Job) {
  switch (job.kind) {
    case 'preview': {
      const preview = await processImage(job.file, { format: 'image/png' }, true);
      return { blob: preview.blob, format: preview.sourceFormat };
    }
    case 'image': {
      validateBatch(job.files);
      const outputs: Output[] = [];
      let total = 0;
      for (const [index, file] of job.files.entries()) {
        const { blob, format, targetMet, width, height, originalBytes } = await processImage(file, job.options);
        total += blob.size;
        if (total > limits.outputBytes) fail('size');
        const suffix = format === 'image/jpeg' ? 'jpg' : format.slice(6);
        const before = job.options.regions?.length ? undefined : await thumbnail(file);
        const after = Math.max(width, height) <= 700 ? blob : await thumbnail(blob);
        outputs.push({
          name: stem(file.name) + '-filefree.' + suffix, blob, before, after, width, height, originalBytes,
          targetMet: job.options.targetBytes === undefined ? undefined : targetMet,
        });
        progress(index + 1, job.files.length);
      }
      return outputs;
    }
    case 'inspect': {
      const { openPdf } = await import('../core/pdf');
      return (await openPdf(job.file)).getPageCount();
    }
    case 'merge': {
      const { mergePdfs } = await import('../core/pdf');
      return [{ name: 'merged.pdf', blob: await mergePdfs(job.files, progress) }];
    }
    case 'photoPdf': {
      const { imagesToPdf } = await import('../core/pdf');
      return [{ name: 'images.pdf', blob: await imagesToPdf(job.files, progress) }];
    }
    case 'organize': {
      const { editPdf } = await import('../core/pdf');
      return [{ name: stem(job.file.name) + '-edited.pdf', blob: await editPdf(job.file, job.pages) }];
    }
    case 'extract':
    case 'split': {
      const { extractPdf } = await import('../core/pdf');
      return (await extractPdf(job.file, job.range, job.kind === 'split', progress)).map(({ page, blob }) =>
        ({ name: stem(job.file.name) + (page === undefined ? '-pages.pdf' : '-page-' + page + '.pdf'), blob }));
    }
    case 'zip': {
      if (job.enforceInputLimits) validateBatch(job.files.map(file => file.blob));
      return [{ name: 'filefree.zip', blob: await zipFiles(job.files.map(item => ({ ...item, name: safeName(item.name) }))) }];
    }
  }
}

scope.onmessage = async (event: MessageEvent<Job>) => {
  try {
    send({ kind: 'done', value: await run(event.data) });
  } catch (error) {
    send({ kind: 'error', code: errorCode(error) });
  }
};
