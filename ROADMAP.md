# Roadmap

## v0.2.0

Homepage image target compression, mobile image compatibility, PDF.js previews and visual page ordering, static tool entries, and GitHub Issues feedback. Includes selected-page PDF to JPG or PNG with ZIP downloads.

## Next release

1. Evaluate a local HEIC/HEIF decoder and its redistribution terms. Validate original Apple photos, orientation and memory on physical iPhones before release.
2. Add PDF compression modes. Preserve searchable text where practical and explain any loss of text or links before rasterizing.
3. Add offline QR generation and scanning. Display decoded addresses as text and open them only on a deliberate user action.

Expand device tests to physical iOS and Android devices. Cover older Safari versions and PDFs that use embedded codecs, fonts or significant raster memory.

## Later

- Evaluate local OCR with a visible, opt-in language resource download, cancellation and an offline cache reset.
- Evaluate a separately built core package after stabilizing its compatibility guarantees.