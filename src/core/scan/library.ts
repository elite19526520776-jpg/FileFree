import { filters } from './enhance';
import { validQuad } from './geometry';
import { checkScanBatch, scanLimits } from './scan';
import type { OcrLine, ScanEdits } from './scan';
import { limits } from '../validation';

export type SavedPage = {
  original: Blob;
  edits: ScanEdits;
  transcript?: { text: string; lines?: OcrLine[] };
};
type StoredPage = Omit<SavedPage, 'original'> & { bytes: ArrayBuffer; mime: string };
export type ScanEntry = {
  id: string; name: string; folder: string; modified: number; count: number; bytes: number;
};

const databaseName = 'filefree-scans:' + import.meta.env.BASE_URL;
export const nameLimit = 80;

function validLabel(value: string) {
  return typeof value === 'string' && value === value.trim() && value.length <= nameLimit;
}

function checkEntry(entry: ScanEntry) {
  if (!entry || !validLabel(entry.name) || !entry.name || !validLabel(entry.folder) ||
    typeof entry.id !== 'string' || !/^[a-f0-9]{32}$/.test(entry.id) ||
    !Number.isSafeInteger(entry.modified) || entry.modified <= 0 || entry.modified > 8.64e15 ||
    !Number.isInteger(entry.count) || entry.count < 1 || entry.count > scanLimits.pages ||
    !Number.isSafeInteger(entry.bytes) || entry.bytes <= 0 || entry.bytes > scanLimits.input) {
    throw new Error('Invalid scan entry');
  }
}

function validLine(line: OcrLine) {
  return typeof line.text === 'string' && line.text.length <= 100_000 &&
    (line.confidence === undefined || (Number.isFinite(line.confidence) && line.confidence >= 0 && line.confidence <= 100)) &&
    [line.x, line.y, line.width, line.height].every(Number.isFinite) &&
    line.x >= 0 && line.y >= 0 && line.width > 0 && line.height > 0 &&
    line.x + line.width <= 1.00001 && line.y + line.height <= 1.00001;
}

// Full image validation and thumbnail generation run in the scanImport worker when reopening.
export function checkSavedPages(pages: SavedPage[]) {
  if (!Array.isArray(pages) || pages.length > scanLimits.pages) throw new Error('Invalid scan count');
  checkScanBatch(pages.map(page => page.original));
  let characters = 0;
  for (const { original, edits, transcript } of pages) {
    if (!(original instanceof Blob) || !original.size || !Array.isArray(edits.quad) ||
      !validQuad(edits.quad) || ![0, 90, 180, 270].includes(edits.turn) || !filters.includes(edits.filter) ||
      ![edits.contrast, edits.brightness].every(value => Number.isFinite(value) && Math.abs(value) <= 50)) {
      throw new Error('Invalid saved page');
    }
    if (transcript !== undefined) {
      const { text, lines } = transcript;
      if (typeof text !== 'string' || (lines !== undefined &&
        (!Array.isArray(lines) || lines.length > 5000 || !lines.every(validLine)))) {
        throw new Error('Invalid transcript');
      }
      characters += text.length + (lines?.reduce((n, line) => n + line.text.length, 0) ?? 0);
      if (characters > 4_000_000) throw new Error('Transcript limit');
    }
  }
  return pages.reduce((total, page) => total + page.original.size, 0);
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;
    const timeout = setTimeout(() => { blocked = true; reject(new Error('Storage timeout')); }, 15_000);
    request.onupgradeneeded = () => {
      const entries = request.result.createObjectStore('entries', { keyPath: 'id' });
      entries.createIndex('folderAndName', ['folder', 'name'], { unique: true });
      request.result.createObjectStore('pages');
    };
    request.onsuccess = () => {
      clearTimeout(timeout);
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onblocked = () => { clearTimeout(timeout); blocked = true; reject(new Error('Database busy')); };
    request.onerror = () => { clearTimeout(timeout); reject(request.error); };
  });
}

// Keep metadata separate so listing the library never materializes the original images.
async function transact<T>(mode: IDBTransactionMode,
  start: (entries: IDBObjectStore, pages: IDBObjectStore) => () => T) {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['entries', 'pages'], mode);
      const timeout = setTimeout(() => {
        try { tx.abort(); } catch { return; }
        reject(new Error('Storage timeout'));
      }, 30_000);
      tx.onabort = () => { clearTimeout(timeout); reject(tx.error ?? new Error('Transaction aborted')); };
      try {
        const result = start(tx.objectStore('entries'), tx.objectStore('pages'));
        tx.oncomplete = () => { clearTimeout(timeout); resolve(result()); };
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally { db.close(); }
}

export async function listScans() {
  const entries: ScanEntry[] = await transact('readonly', store => {
    const request = store.getAll();
    return () => request.result;
  });
  entries.forEach(checkEntry);
  return entries.sort((a, b) => b.modified - a.modified);
}

export async function saveScan(name: string, folder: string, pages: SavedPage[]) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  const entry = { id, name, folder, modified: Date.now(), count: pages.length, bytes: checkSavedPages(pages) };
  checkEntry(entry);
  // Some WebKit storage backends stall on Blob writes. Only copy bounded, compressed source bytes.
  const records: StoredPage[] = [];
  for (const { original, edits, transcript } of pages) {
    // Keep the corrected text only. The original line strings are redundant and may be sensitive.
    records.push({
      bytes: await original.arrayBuffer(), mime: original.type, edits,
      transcript: transcript && {
        text: transcript.text, lines: transcript.lines?.map(line => ({ ...line, text: '' })),
      },
    });
  }
  await transact('readwrite', (entries, bodies) => {
    entries.add(entry);
    bodies.add(records, id);
    return () => undefined;
  });
  return entry;
}

export async function loadScan(id: string) {
  const data: { entry: ScanEntry; pages: StoredPage[] } = await transact('readonly', (entries, bodies) => {
    const entry = entries.get(id);
    const pages = bodies.get(id);
    return () => ({ entry: entry.result, pages: pages.result });
  });
  checkEntry(data.entry);
  if (!Array.isArray(data.pages) || data.pages.length !== data.entry.count) {
    throw new Error('Incomplete scan');
  }
  let total = 0;
  const pages = data.pages.map(({ bytes, mime, edits, transcript }) => {
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength > limits.imageBytes ||
      (total += bytes.byteLength) > scanLimits.input) throw new Error('Invalid scan size');
    return { original: new Blob([bytes], { type: mime }), edits, transcript };
  });
  if (checkSavedPages(pages) !== data.entry.bytes) throw new Error('Incomplete scan');
  return { entry: data.entry, pages };
}

export async function renameScan(entry: ScanEntry, name: string, folder: string) {
  const next = { ...entry, name, folder, modified: Date.now() };
  checkEntry(next);
  await transact('readwrite', entries => {
    const current = entries.get(entry.id);
    current.onsuccess = () => {
      if (current.result?.modified !== entry.modified) entries.transaction.abort();
      else entries.put(next);
    };
    return () => undefined;
  });
  return next;
}

export async function removeScan(id: string) {
  await transact('readwrite', (entries, bodies) => {
    entries.delete(id);
    bodies.delete(id);
    return () => undefined;
  });
}

export async function clearScans() {
  await transact('readwrite', (entries, bodies) => {
    entries.clear();
    bodies.clear();
    return () => undefined;
  });
}
