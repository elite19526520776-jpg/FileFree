import { fail } from '../core/errors';
import type { ScanSource } from '../core/scan/scan';
import { nativePlatform } from '../native/platform';
import type { OcrLanguage } from '../ocr';
import { runJob } from './run';

export async function openRecognizer(language: OcrLanguage, allowedBytes: number, signal: AbortSignal,
  progress: (value: number) => void) {
  const native = nativePlatform() === 'ios' ? await import('../native/mobile') : undefined;
  const session = native ? undefined : await loadModels(language, allowedBytes, signal, progress);
  return {
    close() { session?.close(); },
    async read({ original, edits }: ScanSource) {
      signal.throwIfAborted();
      const [image] = await runJob({ kind: 'scanExport', pages: [{ original, edits }],
        options: { format: 'image/jpeg', paper: 'original', quality: .95 } }, signal);
      signal.throwIfAborted();
      if (!image) fail('scanOcrError');
      const lines = native ? await native.recognizeNative(image.blob,
        language === 'mixed' ? ['zh-Hans', 'zh-Hant', 'en-US'] : [language], signal) :
        await session!.recognize(image.blob);
      signal.throwIfAborted();
      return lines;
    },
  };
}

async function loadModels(language: OcrLanguage, allowedBytes: number, signal: AbortSignal,
  progress: (value: number) => void) {
  const { createOcrSession, getOcrStatus } = await import('../ocr');
  // A cache eviction must not silently increase the download the user approved.
  if ((await getOcrStatus(language)).downloadBytes > allowedBytes) fail('scanOcrUnavailable');
  signal.throwIfAborted();
  return createOcrSession(language, signal, progress);
}
