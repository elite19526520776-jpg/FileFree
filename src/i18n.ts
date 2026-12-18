import { scanEn, scanZh } from './scan-i18n.ts';

const en = {
  ...scanEn,
  skip: 'Skip to content', navTools: 'Tools', navPrivacy: 'Privacy', github: 'GitHub',
  feedback: 'Send feedback',
  language: 'Language', theme: 'Theme', light: 'Light', dark: 'Dark', system: 'System',
  heroTitle: 'Your files stay yours.',
  heroDescription: 'Scan documents, recognize text, organize PDFs and compress images on your device.',
  quickCompress: 'Compress to a target size',
  browse: 'Browse tools', local: 'On-device processing', noAccount: 'No account required',
  offlineReady: 'Ready to use offline', offlinePending: 'Preparing offline access', offlineUnavailable: 'Offline access unavailable',
  install: 'Install app', installHelp: 'Use your browser’s menu to install FileFree or add it to your home screen.',
  artTitle: 'Local workspace', artImage: 'Images', artPdf: 'PDFs', artZip: 'Archives', artStatus: 'On this device',
  toolsTitle: 'File tools', toolsIntro: 'Choose a tool to get started.', search: 'Search tools…',
  all: 'All tools', image: 'Images', pdf: 'PDF', privacy: 'Privacy', archive: 'Archives',
  noTools: 'No matching tools. Try a different search or category.', clearSearch: 'Clear search',
  compress: 'Compress images', compressDesc: 'Reduce file size with a quality setting or a byte target.',
  convert: 'Convert images', convertDesc: 'Switch between JPG, PNG, and WebP in batches.',
  resize: 'Resize images', resizeDesc: 'Set new dimensions in pixels, with optional aspect ratio.',
  merge: 'Merge PDFs', mergeDesc: 'Combine multiple PDFs in the order you choose.',
  split: 'Split or extract PDF', splitDesc: 'Save selected pages together or as individual files.',
  organize: 'Organize PDF', organizeDesc: 'Reorder and rotate individual pages.',
  photoPdf: 'Images to PDF', photoPdfDesc: 'Turn a set of images into one PDF document.',
  pdfImage: 'PDF to images', pdfImageDesc: 'Export selected PDF pages as JPG or PNG.',
  pdfImageResolution: 'Image resolution (long edge)', pdfImageHelp: 'Export up to 40 pages per batch. Images use a white background.',
  pdfExportLimit: 'Select up to 40 pages to export as images.',
  pdfAssets: 'Open a PDF preview or export while online to cache the rendering engine for offline use.',
  metadata: 'Remove image metadata', metadataDesc: 'Export fresh pixels without carrying over source EXIF.',
  redact: 'Redact an image', redactDesc: 'Permanently cover sensitive areas with solid black.',
  zip: 'Create a ZIP', zipDesc: 'Bundle local files into a single downloadable archive.',
  privacyTitle: 'Private by design.',
  privacyBody: 'FileFree processes files on your device without uploading them. Only scans you choose to save go into your local library.',
  privacyCache: 'Your device can also store preferences, saved workflow settings, offline app files and OCR resources.',
  openSource: 'Open source under the MIT License', sourcePending: 'Project GitHub repository is not configured.',
  back: 'All tools', choose: 'Choose files', chooseOne: 'Choose a file', drop: 'or drop files here',
  formatsImage: 'Static JPG, PNG, WebP · 24 MiB each', formatsPdf: 'PDF · 32 MiB each · Up to 300 pages',
  formatsAny: 'Any file type · Up to 80 MiB total', maxBatch: 'Up to 24 files and 80 MiB per batch.',
  selected: 'Selected files', remove: 'Remove', earlier: 'Move up', later: 'Move down', clear: 'Clear files',
  run: 'Process files', cancel: 'Cancel', cancelled: 'Task cancelled.', preparing: 'Reading file…',
  working: 'Processing…', completed: 'Results', download: 'Download', downloadAll: 'Download all as ZIP',
  before: 'Before', after: 'After', reduction: 'smaller', growth: 'larger', same: 'Same size',
  targetMiss: 'Target could not be reached. This is the smallest output found.', targetOk: 'Target reached.',
  settingImage: 'Image settings', format: 'Output format', keep: 'Keep original', jpeg: 'JPG', png: 'PNG', webp: 'WebP',
  quality: 'Quality', pngQuality: 'PNG uses lossless encoding. Quality applies to JPG and WebP.',
  width: 'Width (px)', height: 'Height (px)', auto: 'Auto', dimensionsHelp: 'Set one dimension to keep the aspect ratio. A target may reduce dimensions further.',
  quickTargetHelp: '1 KB = 1,000 bytes. Smaller dimensions may be needed.',
  target: 'Target size (KB)', targetHelp: 'Optional. 1 KB = 1,000 bytes. Smaller dimensions may be needed.',
  pageRange: 'Pages to export', rangeHelp: 'Use numbers and ranges, such as 1, 3–5. Pages are exported in the specified order.',
  allPages: 'All pages', splitEach: 'One PDF per page', rotate: 'Rotate clockwise', page: 'Page',
  reorderHelp: 'Drag the grip to reorder a page, or use the arrow buttons. Select a thumbnail to preview it.',
  reorderPage: 'Drag to move', previewPage: 'Preview page', closePreview: 'Close preview',
  pdfPreviewUnavailable: 'PDF preview is unavailable. You can still reorder and rotate pages using the controls.',
  pageSettings: 'Page order and rotation', needPages: 'Choose a PDF to see its pages.',
  redactionHelp: 'Drag on the image to add a black rectangle, or enter a region using percentages.',
  redactionPreview: 'Image with redaction regions', addRegion: 'Add region', undoRegion: 'Undo last region',
  regionX: 'Left (%)', regionY: 'Top (%)', regionW: 'Width (%)', regionH: 'Height (%)',
  regionAdded: 'Redaction regions', needRegion: 'Add at least one region before exporting.',
  previewUnavailable: 'Preview unavailable.', hideOriginal: 'Before preview hidden for redacted files.',
  empty: 'Choose a non-empty file.', type: 'The file content does not match a supported format.',
  size: 'The file, batch, or output exceeds the size limit.', pixels: 'Image exceeds 8,192 pixels per side or 24 megapixels.',
  fallbackPixels: 'This browser’s compatibility mode supports up to 16 megapixels. Try a smaller image.',
  saveZip: 'Save prepared ZIP',
  count: 'Check the required number of files. A batch can contain up to 24 files and merging requires at least two PDFs.',
  decode: 'This image is damaged or cannot be decoded.', encode: 'This browser could not encode the requested format.',
  settings: 'Check the settings and enter numbers within the specified range.', pages: 'Enter valid PDF pages. The limit is 300 pages.',
  pdfError: 'This PDF could not be read. It may be damaged or password protected.',
  unsupported: 'This file feature or browser capability is unsupported. Animated images are unsupported.',
  timeout: 'This task took too long. Try a smaller file or batch.', unknown: 'Processing failed. Try another file or reload the app.',
} as const;

const zh: Record<keyof typeof en, string> = {
  ...scanZh,
  skip: '跳到主要内容', navTools: '工具', navPrivacy: '隐私', github: 'GitHub',
  feedback: '问题与反馈',
  language: '语言', theme: '主题', light: '浅色', dark: '深色', system: '跟随系统',
  heroTitle: '你的文件，由你掌控。',
  heroDescription: '扫描文档、识别文字、整理 PDF、压缩图片，全程在本机完成。',
  quickCompress: '按目标大小压缩图片',
  browse: '浏览工具', local: '文件在本机处理', noAccount: '无需注册',
  offlineReady: '已可离线使用', offlinePending: '正在准备离线资源', offlineUnavailable: '当前无法离线使用',
  install: '安装应用', installHelp: '可在浏览器菜单中安装 FileFree，或添加到主屏幕。',
  artTitle: '本地工作台', artImage: '图片', artPdf: 'PDF', artZip: '压缩包', artStatus: '存于此设备',
  toolsTitle: '文件工具', toolsIntro: '选择一个工具，立即开始。', search: '搜索工具…',
  all: '全部工具', image: '图片', pdf: 'PDF', privacy: '隐私', archive: '压缩包',
  noTools: '没有匹配的工具，请尝试其他关键词或分类。', clearSearch: '清除搜索',
  compress: '图片压缩', compressDesc: '按质量或目标文件大小压缩图片。',
  convert: '图片转换', convertDesc: '批量转换 JPG、PNG 和 WebP 格式。',
  resize: '调整图片尺寸', resizeDesc: '按像素设置新尺寸，可保留宽高比。',
  merge: '合并 PDF', mergeDesc: '按指定顺序将多份 PDF 合成一份。',
  split: '拆分或提取 PDF', splitDesc: '把指定页面导出到一个 PDF 或逐页保存。',
  organize: '整理 PDF', organizeDesc: '调整 PDF 页面顺序或方向。',
  photoPdf: '图片转 PDF', photoPdfDesc: '按顺序将多张图片合成一个 PDF。',
  pdfImage: 'PDF 转图片', pdfImageDesc: '将指定 PDF 页面导出为 JPG 或 PNG。',
  pdfImageResolution: '输出分辨率（长边）', pdfImageHelp: '每批最多导出 40 页，图片采用白色背景。',
  pdfExportLimit: '单次最多可将 40 页导出为图片。',
  pdfAssets: '请先联网预览或导出一次 PDF，将渲染引擎缓存后再离线使用。',
  metadata: '清除图片元数据', metadataDesc: '重新编码图片，去除原文件的 EXIF 等元数据。',
  redact: '图片敏感区域遮挡', redactDesc: '用黑色实心遮挡永久覆盖敏感像素。',
  zip: '创建 ZIP', zipDesc: '将多个本地文件打包成一个 ZIP。',
  privacyTitle: '隐私内置于设计。',
  privacyBody: '文件在设备上处理，应用不会上传文件。只有你主动保存的扫描件才会进入本地文档库。',
  privacyCache: '本机也会保存偏好设置、主动保存的工作流预设、离线应用资源和按需加载的识别资源。',
  openSource: '采用 MIT 许可证开源', sourcePending: '项目尚未配置 GitHub 仓库。',
  back: '全部工具', choose: '选择文件', chooseOne: '选择一个文件', drop: '或将文件拖到这里',
  formatsImage: '静态 JPG、PNG、WebP · 单个上限 24 MiB', formatsPdf: 'PDF · 单个上限 32 MiB · 最多 300 页',
  formatsAny: '任意文件类型 · 总计上限 80 MiB', maxBatch: '每批最多 24 个文件、总计 80 MiB。',
  selected: '已选文件', remove: '移除', earlier: '上移', later: '下移', clear: '清空文件',
  run: '处理文件', cancel: '取消', cancelled: '任务已取消。', preparing: '正在读取文件…',
  working: '正在处理…', completed: '处理结果', download: '下载', downloadAll: '全部下载为 ZIP',
  before: '处理前', after: '处理后', reduction: '缩小', growth: '增大', same: '大小相同',
  targetMiss: '未达到目标大小，当前输出是尝试中最小的结果。', targetOk: '已达到目标大小。',
  settingImage: '图片设置', format: '输出格式', keep: '保留原格式', jpeg: 'JPG', png: 'PNG', webp: 'WebP',
  quality: '质量', pngQuality: 'PNG 使用无损编码，质量设置只适用于 JPG 和 WebP。',
  width: '宽度（像素）', height: '高度（像素）', auto: '自动', dimensionsHelp: '仅设置一项可保留宽高比。目标大小可能进一步缩小尺寸。',
  quickTargetHelp: '1 KB = 1,000 字节。必要时会缩小图片尺寸。',
  target: '目标大小（KB）', targetHelp: '可选。1 KB = 1,000 字节。必要时会缩小图片尺寸。',
  pageRange: '要导出的页面', rangeHelp: '输入页码和范围，例如 1, 3–5。按指定顺序导出。',
  allPages: '全部页面', splitEach: '每页单独生成 PDF', rotate: '顺时针旋转', page: '第几页',
  reorderHelp: '拖动手柄或使用箭头按钮调整页序，点击缩略图查看页面。',
  reorderPage: '拖动排序', previewPage: '预览页面', closePreview: '关闭预览',
  pdfPreviewUnavailable: '当前无法预览 PDF。仍可用下方控件排序和旋转页面。',
  pageSettings: '页面顺序和方向', needPages: '选择 PDF 以查看页面。',
  redactionHelp: '在图上拖动框选，或输入百分比添加黑色矩形。',
  redactionPreview: '带遮挡区域的图片', addRegion: '添加区域', undoRegion: '撤销上一区域',
  regionX: '左侧（%）', regionY: '顶部（%）', regionW: '宽度（%）', regionH: '高度（%）',
  regionAdded: '遮挡区域', needRegion: '导出前请至少添加一处遮挡。',
  previewUnavailable: '预览不可用。', hideOriginal: '已隐藏遮挡文件的原图预览。',
  empty: '请选择非空文件。', type: '文件实际内容不符合支持的格式。',
  size: '文件、批次或输出超过大小限制。', pixels: '图片边长超过 8,192 像素或总数超过 2,400 万像素。',
  fallbackPixels: '当前浏览器的兼容模式最多支持 1,600 万像素，请尝试较小的图片。',
  saveZip: '保存已打包的 ZIP',
  count: '请检查文件数量。每批最多 24 个文件，合并至少需要两个 PDF。',
  decode: '图片已损坏或无法解码。', encode: '当前浏览器无法编码为所选格式。',
  settings: '请检查设置并输入有效范围内的数字。', pages: '请输入有效的 PDF 页码，最多处理 300 页。',
  pdfError: '无法读取 PDF，文件可能已损坏或设有打开密码。',
  unsupported: '当前文件功能或浏览器能力不受支持。暂不支持动画图片。',
  timeout: '处理超时，请尝试较小的文件或批次。', unknown: '处理失败，请尝试其他文件或刷新页面。',
};

export type Key = keyof typeof en;
export type Language = 'en' | 'zh-CN';
export type Theme = 'light' | 'dark' | 'system';
export type Translate = (key: Key) => string;
export const dictionary: Record<Language, Record<Key, string>> = { en, 'zh-CN': zh };

export function browserLanguage(languages: readonly string[]): Language {
  for (const language of languages) {
    if (/^zh(?:-|$)/i.test(language)) return 'zh-CN';
    if (/^en(?:-|$)/i.test(language)) return 'en';
  }
  return 'en';
}

export function preference(key: string) {
  try { return localStorage.getItem('filefree:' + key); } catch { return null; }
}

export function savePreference(key: string, value: string) {
  try { localStorage.setItem('filefree:' + key, value); } catch { /* Storage may be disabled. */ }
}

export function printBytes(bytes: number, language: Language) {
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  if (bytes < 1000) return format.format(bytes) + ' B';
  if (bytes < 1_000_000) return format.format(bytes / 1000) + ' KB';
  return format.format(bytes / 1_000_000) + ' MB';
}
