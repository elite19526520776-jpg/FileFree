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

## Image encoding

Validate file length, raster headers and declared dimensions before native decode. Decode the source on a worker, honoring the bitmap's orientation. Fill redaction regions on the source bitmap's pixel grid before any scaling. Encode a fresh raster, with transparency flattened to white for JPEG. For a target, try the upper quality first, search lower qualities for lossy encoders, and reduce dimensions within a bounded attempt budget. PNG uses dimension changes. The final byte count is the truth source for target status. Result bitmaps and canvases are released before the worker exits.

## Privacy and persistence

The application never sends or persists input blobs or outputs. Preference storage contains language and theme. The offline cache contains static, versioned web assets. Links to the configured GitHub repository are ordinary user-initiated navigation. See [SECURITY.md](SECURITY.md) for the boundaries of the validation and hosting model.
