import fontkit from '@pdf-lib/fontkit';
import { gunzipSync } from 'fflate';
import {
  beginText, endText, popGraphicsState, pushGraphicsState, setFontAndSize, setTextMatrix,
  setTextRenderingMode, showText, TextRenderingMode,
} from 'pdf-lib';
import type { PDFDocument, PDFPage } from 'pdf-lib';
import { fail } from '../errors';
import type { OcrLine } from './scan';

type Bounds = Omit<OcrLine, 'text'>;
// Use an opaque extension so Android packaging preserves the gzip bytes and file name.
const fontPath = import.meta.env.BASE_URL + 'pdf-assets/text/unifont-15.0.06.bin';
const fontLength = 12_452_236;
// Unifont's hhea ascent divided by unitsPerEm. pdf-lib 1.17 computes descenders
// in unscaled font units, which shifts the baseline for fonts with a 1024-unit em.
const ascent = 896 / 1024;

async function loadFont(pdf: PDFDocument, signal?: AbortSignal) {
  try {
    const response = await fetch(fontPath, { signal });
    if (!response.ok) fail('scanFontError');
    const bytes = new Uint8Array(await response.arrayBuffer());
    signal?.throwIfAborted();
    // Some web servers automatically decompress files served with Content-Encoding: gzip.
    const ttf = bytes[0] === 0x1f && bytes[1] === 0x8b
      ? gunzipSync(bytes, { out: new Uint8Array(fontLength) }) : bytes;
    if (ttf.byteLength !== fontLength) fail('scanFontError');
    pdf.registerFontkit(fontkit);
    return await pdf.embedFont(ttf, { subset: true });
  } catch {
    signal?.throwIfAborted();
    fail('scanFontError');
  }
}

function validateLine(line: OcrLine, supported: Set<number>) {
  if (!line || typeof line.text !== 'string' || line.text.length > 4096) fail('scanTextError');
  const { x, y, width, height } = line;
  if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 ||
    x + width > 1.000001 || y + height > 1.000001) fail('scanTextError');
  for (const character of line.text) {
    const code = character.codePointAt(0)!;
    if (code < 32 || !supported.has(code)) fail('scanTextError');
  }
}

export async function createTextLayer(pdf: PDFDocument, signal?: AbortSignal) {
  const font = await loadFont(pdf, signal);
  const supported = new Set(font.getCharacterSet());
  let characters = 0;
  return {
    hasText: () => characters > 0,
    draw(page: PDFPage, image: Bounds, lines?: readonly OcrLine[]) {
      if (!Array.isArray(lines) || lines.length > 1024) fail('scanTextError');
      if (lines.length === 0) return;
      const name = page.node.newFontDictionary('OCR', font.ref);
      page.pushOperators(pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible));
      for (const line of lines) {
        signal?.throwIfAborted();
        validateLine(line, supported);
        if (!line.text.trim()) continue;
        characters += line.text.length;
        if (characters > 262_144) fail('scanTextError');
        // The raster has already been rotated. Include the page's actual letterboxing,
        // convert top-left coordinates to PDF points and anchor the baseline below the ascent.
        const size = font.sizeAtHeight(line.height * image.height);
        const baseline = image.y + (1 - line.y) * image.height - size * ascent;
        const advance = font.widthOfTextAtSize(line.text, size);
        const horizontalScale = line.width * image.width / advance;
        if (!Number.isFinite(horizontalScale) || horizontalScale <= 0) fail('scanTextError');
        page.pushOperators(
          setFontAndSize(name, size),
          setTextMatrix(horizontalScale, 0, 0, 1, image.x + line.x * image.width, baseline),
          showText(font.encodeText(line.text)),
        );
      }
      page.pushOperators(endText(), popGraphicsState());
    },
  };
}
