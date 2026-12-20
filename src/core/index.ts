export { processImage } from './image';
export { type ImageOptions, type Region } from './image-plan';
export { editPdf, extractPdf, imagesToPdf, mergePdfs, openPdf } from './pdf';
export { parsePages, type PageEdit } from './pages';
export { imageInfo, readImage, readPdf, limits, type ImageFormat } from './validation';
export { zipFiles } from './names';
export { FileFreeError, type ErrorCode } from './errors';
export { planWorkflow, cleanPresets, templates, type Preset, type Workflow } from './scan/workflow';
export { exportPresetBundle, importPresetBundle, workflowBundleFormat, workflowBundleVersion } from './scan/workflow-backup';
export { checkScanBatch, exportScans, importScans, inspectScan, previewScan, scanLimits,
  type OcrLine, type ScanEdits, type ScanOptions, type ScanSource } from './scan/scan';
