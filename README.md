# FileFree

[Open FileFree online](https://elite19526520776-jpg.github.io/FileFree/)

[简体中文](README.zh-CN.md) · v0.7.0 · MIT

FileFree is a free, open-source browser toolbox for everyday image and PDF work. It runs without an account, backend, server database, paid API, or API key.

## Tools

- [FileFree Scan](https://elite19526520776-jpg.github.io/FileFree/tools/scan/) captures documents, imports photos or selected PDF pages, corrects perspective and recognizes text locally. Try the built-in sample or export your own searchable PDF, TXT, JPG, PNG or ZIP.
- Compress JPG, PNG and WebP directly on the homepage with a 50, 100, 200 or 500 KB target, or enter a custom size. Advanced compression, conversion and resizing support batches and before/after previews.
- Merge PDFs, split or extract pages, and rotate or reorder pages with PDF.js thumbnails, larger previews, drag handles and keyboard-friendly arrow buttons.
- Export up to 40 selected PDF pages as JPG or PNG at a 720, 1,440 or 2,400 pixel long edge, individually or in a ZIP.
- Assemble images into a PDF in the selected order.
- Remove source EXIF metadata, or permanently cover image regions with solid black.
- Create ZIP archives and use the installed app offline after its assets finish caching.

The interface supports English and Simplified Chinese, light and dark themes, drag-and-drop input and keyboard controls.

## FileFree Scan

Start the camera on HTTPS or localhost. Use the system photo picker or image import when live cameras are unavailable. Camera switching and the flashlight depend on the browser and hardware. The app stops active tracks when you leave the scanner or hide the page.

Scan processes up to 16 pages and 64 MiB of original files per session. Edges are estimated from contrast, so a low-contrast background or obstructed page may require manual corner adjustment. Use Original or Color document for faint writing, stamps or signatures. Black and white removes color. The editor keeps the original and supports undo for recent adjustments.

Choose original page proportions, A4, A5 or Letter for PDF export. A PDF target applies to the whole file and an image target applies per page. Automatic size reduction for scans stops at a 960-pixel long edge or the original size if smaller. ID sheets keep 1,697 × 2,400 pixels. Check the actual exported size. System sharing passes the export to the system only when you choose to share. If file sharing is unavailable, use the download or ZIP option.

Leave **Pages to export** empty for the full scan, or enter an order such as `3, 1-2` for PDF or images. Adding, deleting or reordering pages resets the selection.

### From a photo to a searchable PDF

1. Choose Document, Worksheet, Receipt, Whiteboard or ID card. Presets affect new photos. PDF import creates full-page image copies up to 2,400 pixels on the long edge. Original links, forms, signatures and text layers are discarded. Keep the source PDF.
2. Adjust the corners, rotation and lighting. For ID copies, select exactly two sides for a single A4 PDF. The optional purpose watermark is flattened into this export. Originals in the library remain unmarked.
3. Run OCR on one page in the editor or on all remaining pages. Choose English, Simplified Chinese, Traditional Chinese or mixed text. On the web, the first recognition button shows the download size before fetching the engine and language files from this site (4.5–9.2 MB). Reuse them offline or remove them under **OCR resources**. Cancellation keeps completed pages.
4. Review the text. Copy it or export UTF-8 TXT in page order. Image changes clear that page’s text. Keep the same line count when correcting text for **Searchable PDF**. It places an invisible layer over the scan using detected line boxes. The first web export loads a 3.14 MB font and helper code. Try a searchable export online before going offline. Accuracy, unusual characters and complex layouts need manual review. Text edits leave the visible pixels unchanged.

### Quick workflows

Add or reopen scans, check their crops, choose pages in **Pages to export**, then open **Quick workflows**. The dialog shows the export order. Leave the range empty for all pages. The workflow creates a separate result without changing edits or transcripts in the workspace.

| Starting point | Output |
| --- | --- |
| HD worksheet | Shadow reduction and A4 PDF at 95% JPEG quality |
| Searchable contract | A4 PDF with a text layer. Keep page edits to reuse corrected text and recognize missing pages only. |
| 200 KB photos | One JPG per page with an adjustable target. Results show missed targets and offer ZIP download. |
| Watermarked ID | Exactly two sides on one A4 sheet. Enter the purpose for each document. |

Adjust the filter, format, paper, quality, size target or recognition language. Switching filters in a searchable workflow runs fresh OCR on all selected pages. To review before exporting, use **Document text** first and keep the page edits in the workflow. Your first web recognition asks before downloading the engine and models.

Use **Save preset** to store up to 16 named configurations on the device. Use a neutral name. Presets omit document files, text, output names, page ranges and watermark content. Select a saved preset to reuse or delete it. Export a versioned JSON backup or import one from another device. Backups contain validated names and settings only, never files, text, page ranges or watermarks. Imports merge without overwriting a local preset. Built-in workflows remain available if local storage is disabled.

### Review recognized lines

Choose **Review lines** under a recognized page. Tap the scan or use the arrow buttons to compare the enlarged image with each line. Jump to scores below 80 when available. Scores come from the original recognition engine and can differ across platforms. They do not measure the accuracy of your edits. Apply corrections to update TXT and the searchable layer. Cancel to discard changes. The review needs line positions and matching line counts, up to 1,024 lines per page.

### Keep a local copy

**Save a copy** stores original images (including photo metadata), edits and current text in IndexedDB. **Saved scans** can search names and folders, reopen a copy, rename, move, delete or clear documents, and show storage use. This library is unencrypted and accessible to others using this profile. Clearing site data, uninstalling or running low on space can remove it. Export important files separately. Closing a scan discards unsaved changes.

## Mobile clients

Capacitor bundles the interface, file save and system sharing for Android and iPhone/iPad. Android bundles Tesseract and its language files. iOS uses VisionKit capture and Vision OCR with device-dependent language support. The unsigned IPA requires personal signing. See [installation instructions](docs/MOBILE.md) and [release assets](https://github.com/elite19526520776-jpg/FileFree/releases). Physical devices and personal signing still need validation.

## Run locally

Install Node.js 22.13+ (22.x LTS) or 24+.

```sh
npm ci
npm run dev
```

To test the production app and its offline cache:

```sh
npm run build
npm run preview
```

Open the localhost URL printed by Vite. Wait for “Ready to use offline,” then disconnect and reload. Use “Install app” or your browser menu on supported platforms. The development server does not register a service worker.

## Deploy to GitHub Pages

1. Push this project to a GitHub repository with `main` as the default branch.
2. On the repository’s **Settings → Pages** page, choose **GitHub Actions** as the source.
3. After CI passes for a new push to `main`, the Pages workflow builds and deploys that commit. For the initial release, you can also select **Actions → GitHub Pages → Run workflow** on `main` after enabling Pages.
4. Open the URL from the deployment job and wait for the offline-ready status. Open a tool, then reload offline to confirm the deployed app works.

The Pages workflow supplies the repository link and base path automatically. For another static host, serve `dist/` using HTTPS. When deploying under a subdirectory, set `BASE_PATH` to a leading- and trailing-slash path such as `/filefree/` at build time. Set `SITE_URL` to the full public URL, including the subpath, when deploying a fork. Set `VITE_GITHUB_URL` to your GitHub repository URL. The build emits tool landing pages, metadata, a sitemap and robots.txt. On a GitHub Pages project subpath, search engines discover the sitemap from the site or Search Console because crawlers read robots.txt only at the domain root. The production build includes the project license and third-party notices.

## Privacy and limits

The website keeps documents in memory unless you save a copy. Cache Storage holds app assets and optional OCR resources, and local storage holds language, theme and explicitly saved workflow presets. Mobile clients temporarily stage files in private app storage for system capture, recognition, saving and sharing. FileFree has no telemetry, upload endpoints, ads, or externally hosted fonts. The static hosting provider may log ordinary asset requests.

- Browsers with Worker, OffscreenCanvas and createImageBitmap use the image worker. If those image capabilities fail, a local HTML Canvas fallback supports up to 16 megapixels. Service workers require HTTPS or localhost, and the browser can clear their cache.
- Image limits are 24 MiB, 8,192 pixels per edge and 24 megapixels. PDF limits are 32 MiB per input and 300 pages per input or merged result. A batch supports 24 files and 80 MiB of input. Generated payloads are bounded. Individual limits can still exceed an older device's memory budget.
- PNG compression is lossless at a fixed size. A byte target can lower dimensions and is not guaranteed. Encoder output varies across browsers. JPEG composites transparency on white. Animated images are unsupported.
- PDFs with opening passwords are unsupported. Editing may remove forms, links, annotations, outlines, or document metadata, and invalidates digital signatures. Page operations provide no PDF sanitization guarantee.
- Open a PDF preview or export while online before using the renderer offline. The renderer and its CMaps and font resources are cached as requested. A different PDF can require resources that have yet to be cached. Some embedded image codecs or fonts can reduce preview fidelity. Page numbering and keyboard reordering remain available when preview loading fails.
- Mobile testing uses Chromium with a Pixel profile and WebKit with an iPhone profile. Physical phones have yet to be verified. See the [roadmap](ROADMAP.md) for HEIC, PDF compression, QR and reusable workflows.

## Architecture and integration

React and TypeScript power the interface, Vite and Tailwind build the static assets, and workers use Canvas and pdf-lib. The framework-independent TypeScript core can be imported from a Vite-compatible project when vendored or linked as source:

```ts
import { processImage, mergePdfs } from './filefree/src/core';

const result = await processImage(photoBlob, {
  format: 'image/webp',
  quality: 0.85,
  targetBytes: 200_000,
});
console.assert(result.targetMet === (result.blob.size <= 200_000));

const merged = await mergePdfs([firstPdfBlob, secondPdfBlob]);
```

To integrate a preset, pass ordered, validated scan sources to `planWorkflow(sources, templates.flowStudy)` from the core. Feed its `pages` and `options` to `exportScans`. For workflows requiring OCR or ID layout, see [the orchestration adapter](src/work/workflow.ts) and its explicit resource consent check.

For CPU-heavy work, call the core from your own module worker. Reuse the [worker adapter](src/work/run.ts) if your bundler supports Vite's Worker URL syntax. The core is source-integrable and is not published to npm.

Report problems via [GitHub Issues](https://github.com/elite19526520776-jpg/FileFree/issues). Include the FileFree and browser versions and a synthetic test file when possible.

See [ARCHITECTURE.md](ARCHITECTURE.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [ROADMAP.md](ROADMAP.md), [CHANGELOG.md](CHANGELOG.md), and [LICENSE](LICENSE).
