import { gunzipSync } from 'fflate';
import load from 'tesseract.js-core/tesseract-core-lstm.js';
import type { Module, Engine } from 'tesseract.js-core/tesseract-core-lstm.js';
import type { OcrLine } from '../core/scan/scan';
import { imageInfo, limits } from '../core/validation';
import type { Reply, Request } from './protocol';

let core: Module;
let engine: Engine;
const send = (message: Reply) => self.postMessage(message);

async function initialize({ wasm, models }: Extract<Request, { kind: 'load' }>) {
  core = await load({
    wasmBinary: wasm,
    print() {}, printErr() {},
    TesseractProgress(percent) {
      send({ kind: 'progress', value: Math.min(1, Math.max(0, (percent - 30) / 70)) });
    },
  });
  for (const { name, data } of models) {
    core.FS.writeFile(name + '.traineddata', gunzipSync(new Uint8Array(data)));
  }
  engine = new core.TessBaseAPI();
  const lstmOnly = 1;
  if (engine.Init(null, models.map(model => model.name).join('+'), lstmOnly) !== 0) throw new Error();
  for (const { name } of models) core.FS.unlink(name + '.traineddata');
  engine.SetPageSegMode(3); // Automatic layout without orientation detection; the editor has applied rotation.
}

function readLines(width: number, height: number): OcrLine[] {
  const lines: OcrLine[] = [];
  const iterator = engine.GetIterator();
  const level = 2; // Tesseract RIL_TEXTLINE
  try {
    iterator.Begin();
    do {
      if (iterator.Empty(level)) continue;
      const text = iterator.GetUTF8Text(level).trim().replace(/(\p{Script=Han}) +(?=\p{Script=Han})/gu, '$1');
      if (!text) continue;
      const { x0, y0, x1, y1 } = iterator.getBoundingBox(level);
      const x = Math.max(0, x0 / width), y = Math.max(0, y0 / height);
      const right = Math.min(1, x1 / width), bottom = Math.min(1, y1 / height);
      const score = iterator.Confidence(level);
      const confidence = score >= 0 && score <= 100 ? Math.round(score) : undefined;
      if (right > x && bottom > y) lines.push({ text, x, y, width: right - x, height: bottom - y, confidence });
    } while (iterator.Next(level));
  } finally {
    core.destroy(iterator);
  }
  return lines;
}

async function recognize(image: Blob) {
  if (!image.size || image.size > limits.imageBytes) throw new Error();
  const buffer = await image.arrayBuffer();
  const { format, width, height } = imageInfo(buffer);
  if (format !== 'image/jpeg' || Math.max(width, height) > 2400) throw new Error();
  core.FS.writeFile('/input', new Uint8Array(buffer));
  try {
    if (engine.SetImageFile(1, 0) !== 0 || engine.Recognize(null) !== 0) throw new Error();
    return readLines(width, height);
  } finally {
    engine.Clear();
    core.FS.unlink('/input');
  }
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if (data.kind === 'load') await initialize(data);
    send({ kind: 'done', lines: data.kind === 'recognize' ? await recognize(data.image) : [] });
  } catch {
    send({ kind: 'error' });
  }
};
