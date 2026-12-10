import type { ScanEdits, ScanSample, ScanSource } from '../../core/scan/scan';

export type StudioPage = ScanSource & ScanSample & { id: number; previous?: ScanEdits };
