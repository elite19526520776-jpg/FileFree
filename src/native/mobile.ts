import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { safeName, archiveNames } from '../core/names';
import { checkScanBatch, scanLimits } from '../core/scan/scan';

type VisionLanguage = 'en-US' | 'zh-Hans' | 'zh-Hant';
type VisionLine = { text: string; x: number; y: number; width: number; height: number };
interface VisionPlugin {
  scan(): Promise<{ id?: string; pages: { path: string; bytes: number }[] }>;
  discard(options: { id: string }): Promise<void>;
  recognize(options: { id: string; uri: string; languages: VisionLanguage[] }): Promise<{ lines: VisionLine[] }>;
  cancelRecognition(options: { id: string }): Promise<void>;
  copyText(options: { text: string }): Promise<void>;
}
const vision = registerPlugin<VisionPlugin>('FileFreeVision');
const nativeFiles = registerPlugin<{ save(options: { uri: string; type: string }): Promise<void> }>('FileFreeFiles');
const cache = Directory.Cache;
const shareRoot = 'filefree-share';
const shareLifetime = 10 * 60_000;

async function remove(path: string) {
  await Filesystem.rmdir({ directory: cache, path, recursive: true }).catch(() => {});
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const h = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}

function asBase64(bytes: Uint8Array) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

async function writeBlob(path: string, blob: Blob, signal?: AbortSignal) {
  const block = 192 * 1024;
  signal?.throwIfAborted();
  for (let offset = 0; offset < Math.max(1, blob.size); offset += block) {
    const data = asBase64(new Uint8Array(await blob.slice(offset, offset + block).arrayBuffer()));
    signal?.throwIfAborted();
    if (offset === 0) await Filesystem.writeFile({ path, directory: cache, data, recursive: true });
    else await Filesystem.appendFile({ path, directory: cache, data });
  }
  return (await Filesystem.getUri({ path, directory: cache })).uri;
}

export async function clearExpiredNativeShares() {
  const stamps = /^\d{13}-[a-f\d-]{36}$/i;
  for (const root of [shareRoot, 'filefree-ocr', 'filefree-save']) {
    const existing = await Filesystem.readdir({ directory: cache, path: root }).catch(() => undefined);
    await Promise.all((existing?.files ?? []).filter(file => stamps.test(file.name) &&
      Date.now() - Number(file.name.slice(0, 13)) > shareLifetime).map(file => remove(root + '/' + file.name)));
  }
}

export async function shareNative(items: readonly { name: string; blob: Blob }[]) {
  await clearExpiredNativeShares();
  const folder = shareRoot + '/' + Date.now() + '-' + randomId();
  const names = archiveNames(items.map(item => item.name));
  try {
    const files = [];
    for (const [index, item] of items.entries()) files.push(await writeBlob(folder + '/' + names[index]!, item.blob));
    await Share.share({ files });
  } catch (error) {
    if (error instanceof Error && /cancel(?:led|ed)?/i.test(error.message)) return;
    throw error;
  } finally {
    // Receivers on Android can read the content URI after the chooser returns.
    window.setTimeout(() => { void remove(folder); }, shareLifetime);
  }
}

export async function saveNative(name: string, blob: Blob) {
  const folder = 'filefree-save/' + Date.now() + '-' + randomId();
  try {
    const uri = await writeBlob(folder + '/' + safeName(name), blob);
    await nativeFiles.save({ uri, type: blob.type || 'application/octet-stream' });
  } finally { await remove(folder); }
}

export async function scanNative() {
  const batch = await vision.scan();
  if (!batch.id) return [];
  try {
    const size = batch.pages.reduce((total, page) => total + page.bytes, 0);
    if (batch.pages.length > scanLimits.pages || size > scanLimits.input) throw new Error('Scan limit');
    const files = [];
    for (const [index, page] of batch.pages.entries()) {
      const local = Capacitor.convertFileSrc(page.path);
      const response = await fetch(local);
      if (!response.ok) throw new Error('Local scan could not be read');
      const blob = await response.blob();
      files.push(new File([blob], 'scan-' + (index + 1) + '.jpg', { type: 'image/jpeg' }));
    }
    if (files.length) checkScanBatch(files);
    return files;
  } finally { await vision.discard({ id: batch.id }).catch(() => {}); }
}

export async function recognizeNative(blob: Blob, languages: VisionLanguage[], signal: AbortSignal) {
  await clearExpiredNativeShares();
  const id = randomId();
  const folder = 'filefree-ocr/' + Date.now() + '-' + id;
  const cancel = () => { void vision.cancelRecognition({ id }).catch(() => {}); };
  try {
    const uri = await writeBlob(folder + '/' + safeName('document.jpg'), blob, signal);
    signal.throwIfAborted();
    signal.addEventListener('abort', cancel, { once: true });
    const result = await vision.recognize({ id, uri, languages });
    signal.throwIfAborted();
    return result.lines.map(line => line.text).join('\n');
  } finally {
    signal.removeEventListener('abort', cancel);
    await remove(folder);
  }
}

export const copyNative = (text: string) => vision.copyText({ text });
