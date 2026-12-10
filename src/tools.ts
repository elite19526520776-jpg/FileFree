import {
  Archive, Combine, FileOutput, ImageDown, Images, ListOrdered, Maximize,
  RectangleEllipsis, Scan, ScanLine, Shuffle,
} from 'lucide-react';
import type { Key } from './i18n';

export const categories = ['all', 'image', 'pdf', 'privacy', 'archive'] as const;
export const tools = [
  { id: 'compress', category: 'image', icon: ImageDown, media: 'image' },
  { id: 'scan', category: 'pdf', icon: ScanLine, media: 'image' },
  { id: 'merge', category: 'pdf', icon: Combine, media: 'pdf' },
  { id: 'convert', category: 'image', icon: Shuffle, media: 'image' },
  { id: 'split', category: 'pdf', icon: FileOutput, media: 'pdf', single: true },
  { id: 'resize', category: 'image', icon: Maximize, media: 'image' },
  { id: 'organize', category: 'pdf', icon: ListOrdered, media: 'pdf', single: true },
  { id: 'photoPdf', category: 'pdf', icon: Images, media: 'image' },
  { id: 'pdfImage', category: 'pdf', icon: Images, media: 'pdf', single: true },
  { id: 'metadata', category: 'privacy', icon: Scan, media: 'image' },
  { id: 'redact', category: 'privacy', icon: RectangleEllipsis, media: 'image', single: true },
  { id: 'zip', category: 'archive', icon: Archive, media: 'any' },
] as const;

export type Tool = (typeof tools)[number];
export const description = (tool: Tool): Key => `${tool.id}Desc`;
export const isImageTool = (tool: Tool) => tool.media === 'image' && tool.id !== 'photoPdf' && tool.id !== 'scan';
