import { describe, expect, it } from 'vitest';
import { degrees, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { editPdf, extractPdf, mergePdfs, openPdf } from '../../src/core/pdf';

async function document(...widths: number[]) {
  const pdf = await PDFDocument.create();
  for (const width of widths) pdf.addPage([width, 300]);
  return pdf;
}
const blob = async (pdf: PDFDocument) => new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' });

describe('PDF integration', () => {
  it('merges in input order and reports progress', async () => {
    const progress: number[] = [];
    const merged = await mergePdfs([await blob(await document(100, 101)), await blob(await document(250))],
      done => progress.push(done));
    expect((await openPdf(merged)).getPages().map(page => page.getWidth())).toEqual([100, 101, 250]);
    expect(progress).toEqual([1, 2]);
  });

  it('extracts pages in chosen order and splits to independent files', async () => {
    const source = await blob(await document(100, 110, 120));
    const [combined] = await extractPdf(source, '3,1', false);
    expect((await openPdf(combined!.blob)).getPages().map(page => page.getWidth())).toEqual([120, 100]);
    const pieces = await extractPdf(source, '2-3', true);
    expect(pieces.map(item => item.page)).toEqual([2, 3]);
    expect(await Promise.all(pieces.map(async item => (await openPdf(item.blob)).getPage(0).getWidth()))).toEqual([110, 120]);
  });

  it('reorders, adds rotation, and strips page annotations and source document metadata', async () => {
    const source = await document(100, 120);
    source.getPage(1).setRotation(degrees(90));
    source.getPage(1).node.set(PDFName.of('AA'), PDFString.of('private-action'));
    source.getPage(1).node.set(PDFName.of('Annots'), source.context.obj([]));
    source.setTitle('private title');
    const edited = await openPdf(await editPdf(await blob(source), [{ index: 1, turn: 270 }, { index: 0, turn: 90 }]));
    expect(edited.getTitle()).toBeUndefined();
    expect(edited.getPages().map(page => [page.getWidth(), page.getRotation().angle])).toEqual([[120, 0], [100, 90]]);
    expect(edited.getPage(0).node.get(PDFName.of('Annots'))).toBeUndefined();
    expect(edited.getPage(0).node.get(PDFName.of('AA'))).toBeUndefined();
  });

  it('rejects corrupt or structurally empty PDFs', async () => {
    await expect(openPdf(new Blob(['%PDF-1.7 corrupt']))).rejects.toMatchObject({ code: 'pdf' });
    const blank = await PDFDocument.create();
    await expect(openPdf(new Blob([new Uint8Array(await blank.save({ addDefaultPage: false }))]))).rejects.toMatchObject({ code: 'pages' });
  });
});
