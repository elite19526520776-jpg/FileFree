import { createReadStream } from 'node:fs';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const folders = ['cmaps', 'standard_fonts'] as const;

export async function copyPdfAssets(root: string, output: string) {
  await mkdir(join(output, 'pdf-assets'), { recursive: true });
  await Promise.all(folders.map(folder => cp(join(root, 'node_modules/pdfjs-dist', folder),
    join(output, 'pdf-assets', folder), {
      recursive: true,
      // Use browser fonts for Liberation: do not redistribute that GPL font family.
      filter: path => !/[/\\](LiberationSans[^/\\]*|LICENSE_LIBERATION)$/.test(path),
    })));
}

export function servePdfAssets(): Plugin {
  return {
    name: 'filefree-pdf-assets',
    apply: 'serve',
    configureServer(server) {
      const base = server.config.base + 'pdf-assets/';
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        if (request.method !== 'GET' || !path?.startsWith(base)) return next();
        const asset = path.slice(base.length);
        if (!/^(cmaps\/[\w-]+\.bcmap|standard_fonts\/Foxit[\w-]+\.pfb)$/.test(asset)) return next();
        const stream = createReadStream(join(server.config.root, 'node_modules/pdfjs-dist', asset));
        stream.on('error', () => { response.statusCode = 404; response.end(); });
        response.setHeader('Content-Type', 'application/octet-stream');
        stream.pipe(response);
      });
    },
  };
}
