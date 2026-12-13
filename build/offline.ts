import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { writeNotices } from './notices.ts';
import { copyPdfAssets } from './pdf-assets.ts';
import { writeStaticPages } from './static-pages.ts';

export function offline(): Plugin {
  let output: string;
  let root: string;
  let base: string;
  return {
    name: 'filefree-offline',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      base = config.base;
      output = join(root, config.build.outDir);
    },
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'",
        },
        injectTo: 'head-prepend',
      }];
    },
    async closeBundle() {
      await writeStaticPages(output, base);
      await writeNotices(root, output);
      await copyPdfAssets(root, output);
      const code = await readFile(new URL('./sw.js', import.meta.url), 'utf8');
      const files = (await readdir(output, { recursive: true, withFileTypes: true }))
        // Only explicit OCR consent may populate the separately deletable resource cache.
        .filter(item => item.isFile() && item.name !== 'sw.js' && item.parentPath !== join(output, 'ocr-assets'))
        .map(item => join(item.parentPath, item.name).slice(output.length + 1).replaceAll('\\', '/'))
        .sort();
      const hash = createHash('sha256').update(code);
      for (const file of files) hash.update(file).update(await readFile(join(output, file)));
      const worker = code.replace("'__REVISION__'", JSON.stringify(hash.digest('hex').slice(0, 16)))
        .replace('["__ASSETS__"]', JSON.stringify(files))
        .replace('["__OPTIONAL__"]', JSON.stringify(files.filter(file =>
          file.startsWith('pdf-assets/') || /^assets\/pdf(?:\.worker)?\.min-.*\.mjs$/.test(file) ||
          /^assets\/(?:mobile|web|text-layer|fontkit(?:\.es)?)-.*\.js$/.test(file))));
      await writeFile(join(output, 'sw.js'), worker);
    },
  };
}
