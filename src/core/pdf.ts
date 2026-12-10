import { PDFDocument, PDFName, degrees } from 'pdf-lib';
import { fail } from './errors';
import { processImage } from './image';
import { parsePages, validateEdits } from './pages';
import type { PageEdit } from './pages';
import { limits, readPdf, validateBatch } from './validation';

export async function openPdf(file: Blob) {
  const bytes = await readPdf(file);
  const { pdf, count } = await (async () => {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    return { pdf, count: pdf.getPageCount() };
  })().catch(() => fail('pdf'));
  if (count < 1 || count > limits.pages) fail('pages');
  return pdf;
}

const fresh = () => PDFDocument.create({ updateMetadata: false });

async function copyInto(output: PDFDocument, input: PDFDocument, edits: readonly PageEdit[]) {
  validateEdits(edits, input.getPageCount());
  // Annotations may contain actions and references to other pages or attachments.
  const annotations = PDFName.of('Annots');
  const actions = PDFName.of('AA');
  for (const edit of edits) {
    const page = input.getPage(edit.index);
    page.node.delete(annotations);
    page.node.delete(actions);
  }
  const copied = await output.copyPages(input, edits.map(edit => edit.index));
  copied.forEach((page, index) => {
    const edit = edits[index]!;
    if (edit.turn) page.setRotation(degrees((page.getRotation().angle + edit.turn) % 360));
    output.addPage(page);
  });
}

async function save(output: PDFDocument) {
  const bytes = await output.save({ updateFieldAppearances: false });
  if (bytes.byteLength > limits.outputBytes) fail('size');
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

export async function mergePdfs(files: readonly Blob[], progress?: (done: number, total: number) => void) {
  validateBatch(files);
  if (files.length < 2) fail('count');
  const output = await fresh();
  for (const [index, file] of files.entries()) {
    const input = await openPdf(file);
    if (output.getPageCount() + input.getPageCount() > limits.pages) fail('pages');
    await copyInto(output, input, input.getPageIndices().map(index => ({ index, turn: 0 })));
    progress?.(index + 1, files.length);
  }
  return save(output);
}

export async function editPdf(file: Blob, edits: readonly PageEdit[]) {
  const input = await openPdf(file);
  const output = await fresh();
  await copyInto(output, input, edits);
  return save(output);
}

export async function extractPdf(file: Blob, range: string, split: boolean,
  progress?: (done: number, total: number) => void) {
  const input = await openPdf(file);
  const pages = parsePages(range, input.getPageCount());
  const groups = split ? pages.map(page => [page]) : [pages];
  const results: { page?: number; blob: Blob }[] = [];
  let total = 0;
  for (const [index, group] of groups.entries()) {
    const output = await fresh();
    await copyInto(output, input, group.map(index => ({ index, turn: 0 })));
    const blob = await save(output);
    total += blob.size;
    if (total > limits.outputBytes) fail('size');
    results.push({ page: split ? group[0]! + 1 : undefined, blob });
    progress?.(index + 1, groups.length);
  }
  return results;
}

const paperSizes = { a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792] } as const;
export type Paper = 'original' | keyof typeof paperSizes;

export async function createImagePdf(paper: Paper = 'original') {
  if (paper !== 'original' && !Object.hasOwn(paperSizes, paper)) fail('settings');
  const output = await fresh();
  let total = 0;
  return {
    async add(jpeg: Blob) {
      total += jpeg.size;
      if (total > limits.outputBytes) fail('size');
      const image = await output.embedJpg(await jpeg.arrayBuffer());
      const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
      let width = image.width * scale, height = image.height * scale;
      let pageWidth = width, pageHeight = height;
      if (paper !== 'original') {
        const [short, long] = paperSizes[paper];
        [pageWidth, pageHeight] = width > height ? [long, short] : [short, long];
        const fit = Math.min((pageWidth - 30) / width, (pageHeight - 30) / height);
        width *= fit;
        height *= fit;
      }
      const page = output.addPage([pageWidth, pageHeight]);
      page.drawImage(image, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
    },
    save: () => save(output),
  };
}

export async function imagesToPdf(files: readonly Blob[], progress?: (done: number, total: number) => void, signal?: AbortSignal) {
  validateBatch(files);
  const output = await createImagePdf();
  for (const [index, file] of files.entries()) {
    const rendered = await processImage(file, { format: 'image/jpeg', quality: 0.92 }, false, signal);
    await output.add(rendered.blob);
    progress?.(index + 1, files.length);
  }
  return output.save();
}
