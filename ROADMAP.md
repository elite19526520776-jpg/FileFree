# Roadmap

## v0.1.0

Image compression, conversion and resizing, PDF composition and editing, image privacy tools, ZIP archives, and offline installation.

## Next release

- Add QR generation and image decoding with bundled, offline libraries. Display decoded content as text and require an explicit action before opening URLs.
- Add PDF-to-image rendering in a dedicated worker. Establish byte, page and raster budgets and test hostile and malformed input handling.
- Extend testing to physical iOS and Android devices and additional desktop browser engines.

## Later

- Evaluate local OCR with a visible, opt-in language resource download, cancellation, and an offline cache reset. Audit model and runtime licenses before distributing them.
- Evaluate a separately built core package once the API and compatibility guarantees have stabilized.
