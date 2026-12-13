import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const sources = {
  engine: 'tesseract.js-core/tesseract-core-lstm.wasm',
  eng: '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  chi_sim: '@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz',
  chi_tra: '@tesseract.js-data/chi_tra/4.0.0_best_int/chi_tra.traineddata.gz',
};

// Keep the gzip payload opaque to hosting/CDN content-encoding heuristics.
export function ocrAssets(): Plugin {
  const assets = Object.entries(sources).map(([key, file]) => {
    const source = readFileSync(join('node_modules', file));
    const hash = createHash('sha256').update(source).digest('hex');
    const name = 'ocr-assets/' + key + '-' + hash.slice(0, 16) + '.bin';
    return { key, source, manifest: { name, hash, bytes: source.byteLength } };
  });
  return {
    name: 'filefree-ocr-assets',
    config() {
      return { define: { __OCR_ASSETS__: JSON.stringify(Object.fromEntries(
        assets.map(({ key, manifest }) => [key, manifest]),
      )) } };
    },
    generateBundle() {
      // The native iOS bridge uses Vision and doesn't need the web engine or language data.
      if (process.env.FILEFREE_NATIVE === 'ios') return;
      for (const { manifest, source } of assets) this.emitFile({ type: 'asset', fileName: manifest.name, source });
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const asset = assets.find(item => request.url === server.config.base + item.manifest.name);
        if (request.method !== 'GET' || !asset) return next();
        response.setHeader('Content-Type', 'application/octet-stream');
        response.end(asset.source);
      });
    },
  };
}
