import type { OcrLine } from '../core/scan/scan';
import { nativePlatform } from '../native/platform';
import type { Model, Reply, Request } from './protocol';

type Asset = { name: string; hash: string; bytes: number };
declare const __OCR_ASSETS__: Record<'engine' | Model, Asset>;
export type OcrLanguage = 'mixed' | 'zh-Hans' | 'zh-Hant' | 'en-US';
const models: Record<OcrLanguage, Model[]> = {
  mixed: ['chi_sim', 'chi_tra', 'eng'], 'zh-Hans': ['chi_sim'], 'zh-Hant': ['chi_tra'], 'en-US': ['eng'],
};
const cacheName = 'filefree-ocr:' + import.meta.env.BASE_URL;
const url = (asset: Asset) => new URL(import.meta.env.BASE_URL + asset.name, location.href).href;

async function openCache() {
  try {
    if (!nativePlatform() && 'caches' in window) return await caches.open(cacheName);
  } catch { /* Private browsing may disable Cache Storage. Use in-memory resources in that case. */ }
}

export async function getOcrStatus(language: OcrLanguage) {
  const assets = __OCR_ASSETS__;
  if (nativePlatform()) return { downloadBytes: 0, cachedBytes: 0 };
  const cache = await openCache();
  const keys = await cache?.keys();
  const names = new Set(keys?.map(key => key.url));
  const current = Object.values(assets);
  // The model cache has its own lifetime, independent of app shell updates.
  for (const key of keys ?? []) {
    if (!current.some(asset => url(asset) === key.url)) await cache?.delete(key);
  }
  const needed = [assets.engine, ...models[language].map(name => assets[name])];
  const downloadBytes = needed.reduce((n, asset) => names.has(url(asset)) ? n : n + asset.bytes, 0);
  const cachedBytes = current.reduce((n, asset) => names.has(url(asset)) ? n + asset.bytes : n, 0);
  return { downloadBytes, cachedBytes };
}

export async function clearOcrCache() {
  if ('caches' in window) await caches.delete(cacheName);
}

async function readAsset(asset: Asset, cache: Cache | undefined, signal: AbortSignal) {
  signal.throwIfAborted();
  const address = url(asset);
  const stored = await cache?.match(address);
  const response = stored ?? await fetch(address, { signal, cache: 'no-store', mode: 'same-origin', redirect: 'error' });
  if (!response.ok) throw new Error();
  const data = await response.arrayBuffer();
  signal.throwIfAborted();
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (data.byteLength !== asset.bytes || hash !== asset.hash) {
    if (stored) await cache?.delete(address);
    throw new Error();
  }
  signal.throwIfAborted();
  if (!stored && cache) {
    try { await cache.put(address, new Response(data)); }
    catch { /* Quota exhaustion should not prevent a one-off scan. */ }
  }
  return data;
}

export async function createOcrSession(language: OcrLanguage, signal: AbortSignal, progress: (value: number) => void) {
  const assets = __OCR_ASSETS__;
  const cache = await openCache();
  const selected = models[language];
  const total = selected.length + 2;
  const wasm = await readAsset(assets.engine, cache, signal);
  progress(1 / total);
  const entries = [];
  for (const name of selected) {
    entries.push({ name, data: await readAsset(assets[name], cache, signal) });
    progress((1 + entries.length) / total);
  }
  signal.throwIfAborted();
  const worker = new Worker(new URL('./recognition.worker.ts', import.meta.url), { type: 'module' });
  let pending: { resolve: (value: OcrLine[]) => void; reject: () => void } | undefined;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', close);
    worker.terminate();
    pending?.reject();
    pending = undefined;
  }
  signal.addEventListener('abort', close, { once: true });
  worker.onerror = event => { event.preventDefault(); close(); };
  worker.onmessageerror = close;
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (!pending) return;
    if (data.kind === 'progress') { progress(data.value); return; }
    if (data.kind === 'error') pending.reject();
    else pending.resolve(data.lines);
    pending = undefined;
  };
  async function execute(request: Request, transfer: Transferable[] = []) {
    signal.throwIfAborted();
    if (pending || closed) throw new Error();
    const timeout = setTimeout(close, 120_000);
    try {
      return await new Promise<OcrLine[]>((resolve, reject) => {
        pending = { resolve, reject: () => reject(signal.reason ?? new Error()) };
        worker.postMessage(request, transfer);
      });
    } finally {
      clearTimeout(timeout);
      pending = undefined;
    }
  }
  try {
    await execute({ kind: 'load', wasm, models: entries }, [wasm, ...entries.map(model => model.data)]);
    progress(1);
    return {
      recognize(image: Blob) {
        progress(0);
        return execute({ kind: 'recognize', image });
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}
