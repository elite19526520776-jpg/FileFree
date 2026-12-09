import moduleUrl from 'pdfjs-dist/legacy/build/pdf.min.mjs?url';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { fail } from './errors';
import { limits, readPdf } from './validation';

export type PdfRender = Awaited<ReturnType<typeof openPdfRender>>;

export async function openPdfRender(file: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  const bytes = await readPdf(file);
  const runtime: typeof import('pdfjs-dist') = await import(/* @vite-ignore */ moduleUrl);
  signal.throwIfAborted();

  const port = new Worker(workerUrl, { type: 'module' });
  const worker = runtime.PDFWorker.create({ port, verbosity: 0 });
  const base = new URL(import.meta.env.BASE_URL + 'pdf-assets/', location.href);
  const task = runtime.getDocument({
    data: bytes,
    worker,
    verbosity: 0,
    stopAtErrors: true,
    maxImageSize: 16_000_000,
    canvasMaxAreaInBytes: 32_000_000,
    useWasm: false,
    isImageDecoderSupported: false,
    cMapUrl: new URL('cmaps/', base).href,
    standardFontDataUrl: new URL('standard_fonts/', base).href,
  });

  let rejectSession: (error: Error) => void = () => {};
  const stopped = new Promise<never>((_, reject) => { rejectSession = reject; });
  void stopped.catch(() => {});
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    rejectSession(new Error('PDF rendering stopped'));
    signal.removeEventListener('abort', close);
    void task.destroy().catch(() => {}).finally(() => { worker.destroy(); port.terminate(); });
    // Some worker errors prevent an acknowledgement of the destroy message.
    setTimeout(() => { if (!worker.destroyed) { worker.destroy(); port.terminate(); } }, 500);
  };
  port.addEventListener('error', close, { once: true });
  signal.addEventListener('abort', close, { once: true });
  const timer = setTimeout(close, 30_000);
  let pdf: Awaited<typeof task.promise>;
  try {
    pdf = await Promise.race([task.promise, stopped]);
    signal.throwIfAborted();
    if (!pdf.numPages || pdf.numPages > limits.pages) fail('pages');
  } catch (error) {
    close();
    throw error;
  } finally { clearTimeout(timer); }

  let queue: Promise<unknown> = Promise.resolve();
  return {
    close,
    count: pdf.numPages,
    render(index: number, turn: number, canvas: HTMLCanvasElement, edge: number, request: AbortSignal) {
      const result = queue.then(async () => {
        request.throwIfAborted();
        signal.throwIfAborted();
        if (closed || !Number.isInteger(index) || index < 0 || index >= pdf.numPages) fail('pages');
        const timeout = setTimeout(close, 20_000);
        try {
          const page = await Promise.race([pdf.getPage(index + 1), stopped]);
          try {
            request.throwIfAborted();
            signal.throwIfAborted();
            const rotation = (page.rotate + turn) % 360;
            const size = page.getViewport({ scale: 1, rotation });
            const dimension = Math.max(size.width, size.height);
            if (!(dimension > 0 && Number.isFinite(dimension))) fail('pdf');
            const viewport = page.getViewport({ scale: Math.min(8, edge / dimension), rotation });
            canvas.width = Math.max(1, Math.floor(viewport.width));
            canvas.height = Math.max(1, Math.floor(viewport.height));
            const render = page.render({ canvas, viewport, annotationMode: runtime.AnnotationMode.DISABLE, background: '#fff' });
            const cancel = () => render.cancel();
            request.addEventListener('abort', cancel, { once: true });
            signal.addEventListener('abort', cancel, { once: true });
            if (request.aborted || signal.aborted) cancel();
            try { await Promise.race([render.promise, stopped]); }
            finally {
              request.removeEventListener('abort', cancel);
              signal.removeEventListener('abort', cancel);
            }
          } finally { page.cleanup(); }
        } finally { clearTimeout(timeout); }
      });
      queue = result.catch(() => {});
      return result;
    },
  };
}
