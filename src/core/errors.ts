export type ErrorCode = 'empty' | 'type' | 'size' | 'pixels' | 'fallbackPixels' | 'count' | 'decode' |
  'scanOcrError' | 'scanOcrUnavailable' | 'scanOcrEmpty' |
  'encode' | 'settings' | 'pages' | 'scanCorners' | 'scanBatchLimit' | 'scanNativeError' | 'scanFontError' |
  'scanTextError' | 'pdfExportLimit' | 'pdfAssets' | 'pdf' | 'unsupported' | 'timeout' | 'unknown';

export class FileFreeError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'FileFreeError';
  }
}

export function fail(code: ErrorCode): never {
  throw new FileFreeError(code);
}

export function errorCode(error: unknown): ErrorCode {
  return error instanceof FileFreeError ? error.code : 'unknown';
}
