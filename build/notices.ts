import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Build tools whose code is also emitted into the browser bundle.
const buildRuntime = new Set(['node_modules/vite', 'node_modules/rolldown', 'node_modules/tailwindcss', 'node_modules/@capacitor/android', 'node_modules/@capacitor/ios']);
const compatible = new Set(['MIT', 'ISC', '(MIT AND Zlib)', '0BSD', 'Apache-2.0']);
// These pinned packages declare MIT but omit a license file in the npm archive.
const bundledNotices = new Set([
  '@pdf-lib/fontkit@1.1.1', '@tesseract.js-data/eng@1.0.0',
  '@tesseract.js-data/chi_sim@1.0.0', '@tesseract.js-data/chi_tra@1.0.0',
]);
type Package = { dev?: boolean; optional?: boolean; version: string; license?: string };

export async function writeNotices(root: string, output: string) {
  const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8')) as { packages: Record<string, Package> };
  const entries = await Promise.all(Object.entries(lock.packages)
    .filter(([path, item]) => path && (!item.dev || buildRuntime.has(path)) &&
      !(item.optional && path.startsWith('node_modules/@napi-rs/canvas')))
    .map(async ([path, item]) => {
      const dir = join(root, path);
      const id = path.split('node_modules/').at(-1) + '@' + item.version;
      if (bundledNotices.has(id) && item.license === 'MIT') return id + ' (see Fontkit and OCR resources)';
      const files = (await readdir(dir)).filter(file => /^(licen[cs]e|notice|copyright|third-party)/i.test(file)).sort();
      if (!files.length || !item.license || !compatible.has(item.license)) throw new Error('Review license for ' + path);
      const licenseText = await Promise.all(files.map(file => readFile(join(dir, file), 'utf8')));
      return [id + ' (' + item.license + ')', ...licenseText].join('\n\n');
    }));
  entries.push(await readFile(join(root, 'build/ocr-font-notices.txt'), 'utf8'));
  await writeFile(join(output, 'THIRD_PARTY_NOTICES.txt'), entries.join('\n\n----------------\n\n') + '\n');
  await writeFile(join(output, 'LICENSE.txt'), await readFile(join(root, 'LICENSE'), 'utf8'));
}
