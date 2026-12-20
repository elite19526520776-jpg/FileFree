# Architecture

```text
Browser UI → typed worker request → file inspection → core operation → Blob result
                                          ↓
                               errors and progress messages
```

- `src/core` exposes framework-independent TypeScript, with browser APIs for bitmap processing and pdf-lib for PDF operations. Its public source entry is `index.ts`.
- `src/work` encodes requests, starts one dedicated worker per operation, and releases it on every terminal outcome. A timed-out browser input or canceled task cannot update the active job. PDF and ZIP code are loaded on demand. Browser workers suppress parser warnings that could quote raw input values.
- `src/ui` owns browser preferences, file selection, temporary URL lifetimes, previews, progress, and download actions. Production builds generate static tool paths and English metadata. Former tool fragments still route to the same tools.
- `build` generates a versioned service worker from the production file list, including lazy chunks and worker assets. Cache names include scope and content revision. Updating waits for the old controlled tabs to close. The worker serves only build assets and the app's known navigation URLs. PDF.js modules, font data and CMaps enter the cache when requested.
- `tests/unit` checks plans, content sniffing, binary archive outputs, and pdf-lib round trips. `tests/e2e` checks production builds at a GitHub Pages-style subpath in Chromium desktop and mobile profiles.

## PDF preview and raster export

The organizer shares one PDF.js worker per file. It serializes rendering, draws only visible thumbnail canvases, cancels work as previews leave view and destroys the worker when the file is cleared. PDF writes still run in the separate pdf-lib worker. Export reuses the renderer with bounded canvas dimensions, result bytes and page count.

## Scan workspace

The lazy Scan route imports the same typed job client as the other tools. Scan inspection and rendering use validated image bytes and orientation-aware decoding. A bounded edge detector finds supported convex quadrilaterals on a downsampled raster. The renderer maps output pixels through a four-point homography, resamples them, then applies brightness, contrast and optional local paper illumination correction. The pipeline has no external model or service.

The UI retains original files, bounded preview blobs and edit parameters in memory. It stops camera tracks on navigation, visibility loss or explicit stop. It transfers a small preview frame for edge detection at a time. Export processing reads one original at a time, reuses the image size encoder and PDF image composer, then releases canvases and the Worker. Browsers without Worker raster capabilities use the bounded HTML Canvas fallback.

## Recognition and searchable export

Scan export resolves a range against the current page list using the shared page parser. The regular batch OCR button processes the complete document independently of export selection. Quick workflows act only on selected pages. The iOS adapter renders and stages one corrected JPEG at a time. The workspace keeps transcripts in memory with the corresponding page ID and edit snapshot. Reordering preserves text, while replacing or changing a page invalidates its transcript. Cancellation stops the current request and leaves completed results available. The batch action skips completed pages, including manually edited or empty results. TXT uses UTF-8 with form feed separators.

The web and Android paths use `src/ocr`. The build derives a SHA-256 and byte length for each Tesseract WASM and compressed language resource. Web recognition requests the selected resources only after an explicit action. The separate, base-scoped OCR cache can be cleared independently. Android ships the binaries. The iOS release omits them and calls Vision. Each web batch reuses one dedicated worker and passes corrected pages in sequence. Completion or cancellation disposes of the worker. OCR text and normalized top-left line boxes share the same edit snapshot.

`src/core/scan/text-layer.ts` loads fontkit and a local compressed Unifont only for searchable PDFs. It maps line boxes through the final image placement, including page margins and the PDF bottom-left origin. The image has already been rotated for OCR. The layer uses invisible text rendering with a subset font. Invalid geometry, unsupported glyphs and excessive text trigger an error. Edits must preserve line count. ID composites take a separate path with one flattened A4 image and no text layer. Imported PDF pages use the existing PDF.js raster pipeline, preserving the page frame.

## Workflow execution and review

`src/core/scan/workflow.ts` validates typed settings, constructs an ordered set of export copies and identifies pages needing recognition. The work adapter in `src/work/workflow.ts` runs OCR and export sequentially with one cancellation signal. Existing text boxes are reusable when the filter is unchanged by the workflow. Explicit filter overrides invalidate text for that run. The workflow never mutates the editor’s originals, crops, rotations, or corrected text. ID workflows require a purpose supplied at run time.

`src/work/recognize.ts` shares the OCR session lifecycle between manual recognition and workflows. Web model availability is checked against the approved byte count. Vision returns the top candidate score on a 0–100 scale. Tesseract reads the line iterator’s score. Missing scores remain absent. The review dialog renders a single corrected page at OCR resolution, magnifies one line at a time and keeps changes in a temporary draft. Applying the draft replaces text while retaining geometry and original scores.

## Mobile distribution

Capacitor packages the root-path web build. The native-only adapters load on demand. Swift bridges VisionKit scans, Apple Vision text recognition, and the iOS file picker. Android uses the shared WebView scanner and a Storage Access Framework picker. Both platforms stage export files in app-private caches and chunk binary bridge transfers. Native installs ship with offline assets. The website keeps its service worker and subpath routes.

## Image encoding

Validate file length, raster headers and declared dimensions before native decode. Decode the source on a worker, honoring the bitmap's orientation. Fill redaction regions on the source bitmap's pixel grid before any scaling. Encode a fresh raster, with transparency flattened to white for JPEG. For a target, try the upper quality first, search lower qualities for lossy encoders, and reduce dimensions within a bounded attempt budget. PNG uses dimension changes. The final byte count is the truth source for target status. Result bitmaps and canvases are released before the worker exits.

## Privacy and persistence

The web app holds document bytes in memory by default. On explicit save, `src/core/scan/library.ts` stores a new copy in a base-scoped IndexedDB database. Separate metadata and page stores share a transaction. Search reads only names and folders. Bounded ArrayBuffers preserve originals, including metadata. Copies include edits, corrected transcripts and line boxes. Reopening reconstructs previews and new session IDs. Export settings and watermarks are transient. Deleting saved scans and clearing cached OCR data are independent controls. Mobile bridges temporarily stage files in the app's local sandbox for scan import, OCR, saving or sharing. Scan import and recognition remove staged files after use. Sharing retains files briefly to let the receiving app read them. Local storage contains language and theme. It also holds up to 16 opt-in workflow names and validated settings under a versioned, base-scoped key. Workflow backup uses a separate versioned JSON envelope, a 128 KiB input limit and the same allowlist. Import merges names without overwriting local presets and never serializes files, transcripts, page ranges or watermarks. The offline cache contains static, versioned web assets. Links to the configured GitHub repository are ordinary user-initiated navigation. See [SECURITY.md](SECURITY.md) for the boundaries of the validation and hosting model.
