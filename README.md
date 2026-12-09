# FileFree

[Open FileFree online](https://elite19526520776-jpg.github.io/FileFree/)

[简体中文](README.zh-CN.md) · v0.1.0 · MIT

FileFree is a free, open-source browser toolbox for everyday image and PDF work. It runs without an account, backend, database, paid API, or API key.

## Tools

- Compress, resize or convert static JPG, PNG and WebP images in batches. Control quality or target size, compare previews, and download the results individually or together.
- Merge PDFs, export selected pages, split them into individual PDFs, and reorder or rotate pages.
- Assemble images into a PDF in the selected order.
- Remove source EXIF metadata, or permanently cover image regions with solid black.
- Create ZIP archives and use the installed app offline after its assets finish caching.

The interface supports English and Simplified Chinese, light and dark themes, drag-and-drop input and keyboard controls.

## Run locally

Install Node.js 22.12+ (22.x LTS) or 24+.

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

The Pages workflow supplies the repository link and base path automatically. For another static host, serve `dist/` using HTTPS. When deploying under a subdirectory, set `BASE_PATH` to a leading- and trailing-slash path such as `/filefree/` at build time. Optionally set `VITE_GITHUB_URL` to your GitHub repository URL. The production build includes the project license and third-party notices.

## Privacy and limits

Files and results stay in browser memory. Cache Storage holds app assets, and local storage holds only language and theme preferences. FileFree has no telemetry, upload endpoints, ads, or externally hosted fonts. The static hosting provider may log ordinary asset requests.

- Use a current browser with Worker, OffscreenCanvas and createImageBitmap support for image tasks. Service workers require HTTPS or localhost and may be blocked or evicted by the browser.
- Image limits are 24 MiB, 8,192 pixels per edge and 24 megapixels. PDF limits are 32 MiB per input and 300 pages per input or merged result. A batch supports 24 files and 80 MiB of input. Generated payloads are bounded. Individual limits can still exceed an older device's memory budget.
- PNG compression is lossless at a fixed size. A byte target can lower dimensions and is not guaranteed. Encoder output varies across browsers. JPEG composites transparency on white. Animated images are unsupported.
- PDFs with opening passwords are unsupported. Editing may remove forms, links, annotations, outlines, or document metadata, and invalidates digital signatures. Page operations provide no PDF sanitization guarantee.
- PDF pages in the organizer are shown by page number and rotation. PDF rendering, OCR and QR tools are planned in [ROADMAP.md](ROADMAP.md).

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

For CPU-heavy work, call the core from your own module worker. Reuse the [worker adapter](src/work/run.ts) if your bundler supports Vite's Worker URL syntax. The core is source-integrable and is not published to npm.

See [ARCHITECTURE.md](ARCHITECTURE.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [ROADMAP.md](ROADMAP.md), [CHANGELOG.md](CHANGELOG.md), and [LICENSE](LICENSE).
