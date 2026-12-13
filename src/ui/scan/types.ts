import type { ScanEdits, ScanSample, ScanSource } from '../../core/scan/scan';

export type Transcript = { edits: ScanEdits; text: string };
export type StudioPage = ScanSource & ScanSample & { id: number; previous?: ScanEdits; transcript?: Transcript };
