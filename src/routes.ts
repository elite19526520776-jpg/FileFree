import type { Tool } from './tools';

export const toolPaths = {
  compress: 'compress-image',
  scan: 'scan',
  convert: 'convert-image',
  resize: 'resize-image',
  merge: 'merge-pdf',
  split: 'split-pdf',
  organize: 'organize-pdf',
  photoPdf: 'images-to-pdf',
  pdfImage: 'pdf-to-image',
  metadata: 'remove-image-metadata',
  redact: 'redact-image',
  zip: 'create-zip',
} satisfies Record<Tool['id'], string>;

export function toolPath(id: Tool['id']) {
  return 'tools/' + toolPaths[id] + '/';
}
