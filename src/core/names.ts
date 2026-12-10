import { fail } from './errors';
import { limits } from './validation';

export function safeName(name: string) {
  // Strip control characters and path separators from download names.
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/^[. ]+|[. ]+$/g, '').slice(0, 140);
  if (clean === '__proto__') return '_file-__proto__';
  if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean)) return '_' + clean;
  return clean || 'file';
}

export function stem(name: string) {
  return safeName(name.replace(/\.[^.]*$/, ''));
}

export function archiveNames(names: readonly string[]) {
  const used = new Set<string>();
  return names.map(name => {
    const clean = safeName(name);
    let candidate = clean;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      const split = clean.lastIndexOf('.');
      candidate = split < 0 ? clean + '-' + suffix : clean.slice(0, split) + '-' + suffix + clean.slice(split);
      suffix++;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

export async function zipFiles(files: readonly { name: string; blob: Blob }[], signal?: AbortSignal) {
  if (!files.length) fail('empty');
  if (files.reduce((sum, item) => sum + item.blob.size, 0) > limits.outputBytes) fail('size');
  const { zipSync } = await import('fflate');
  const entries: Record<string, Uint8Array> = Object.create(null);
  const names = archiveNames(files.map(file => file.name));
  for (const [index, file] of files.entries()) {
    signal?.throwIfAborted();
    entries[names[index]!] = new Uint8Array(await file.blob.arrayBuffer());
  }
  signal?.throwIfAborted();
  const bytes = zipSync(entries, { level: 0 });
  return new Blob([new Uint8Array(bytes)], { type: 'application/zip' });
}
