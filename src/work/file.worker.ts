import { errorCode } from '../core/errors';
import { previewImage, processImages } from './image-jobs';
import { safeName, stem, zipFiles } from '../core/names';
import { validateBatch } from '../core/validation';
import type { Reply, WorkerJob } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
// pdf-lib diagnostics can quote parsed values. Keep parser diagnostics inside this job.
console.warn = () => { /* Worker replies contain only localized error codes. */ };
const send = (result: Reply) => scope.postMessage(result);
const progress = (done: number, total: number) => send({ kind: 'progress', done, total });

async function run(job: WorkerJob) {
  switch (job.kind) {
    case 'scanEdges':
    case 'scanImport':
    case 'scanPreview':
    case 'scanExport': {
      const { runScan } = await import('./scan-jobs');
      return runScan(job, progress);
    }
    case 'preview': return previewImage(job.file);
    case 'image': return processImages(job, progress);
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

scope.onmessage = async (event: MessageEvent<WorkerJob>) => {
  try {
    send({ kind: 'done', value: await run(event.data) });
  } catch (error) {
    send({ kind: 'error', code: errorCode(error) });
  }
};
