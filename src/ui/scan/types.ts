import type { OcrLine, ScanEdits, ScanSample, ScanSource } from '../../core/scan/scan';

export type Transcript = { edits: ScanEdits; text: string; lines?: OcrLine[] };
export type StudioPage = ScanSource & ScanSample & { id: number; previous?: ScanEdits; transcript?: Transcript };
