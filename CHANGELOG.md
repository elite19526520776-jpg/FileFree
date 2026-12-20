# Changelog

## 0.7.0

- Added portable workflow preset backup and restore. The versioned JSON format contains validated names and settings only, stays under a 128 KiB import limit and merges without overwriting local presets.
- Added browser coverage for backup round trips, duplicate protection and private-data exclusion on desktop, mobile Chromium and iPhone WebKit profiles.
- Updated the web and native package version to 0.7.0 and documented the backup privacy boundary.

## 0.6.0

- Added Quick workflows for HD worksheets, searchable contracts, targeted JPG batches and watermarked two-sided ID sheets. Jobs respect selected page order and preserve workspace edits.
- Save up to 16 named presets on the device. Files, transcripts, page numbers, output names and watermarks stay out of saved settings. Built-ins work without persistent storage.
- Compare recognized lines with a magnified crop, jump to low-confidence lines and correct the text before TXT or searchable PDF export. The original image stays unchanged.
- Reuse reviewed text in searchable workflows and recognize only missing pages. A filter override runs a fresh OCR pass for that export. The web app shows the required download size first.
- Added tests for real Chinese OCR and searchable PDF round trips, cancellation, offline presets, local storage limits, ordered ZIP output and simulated mobile layouts. No new runtime dependencies.

## 0.5.0

- Turn photos and selected PDF pages into searchable PDFs. The new text layer uses OCR line positions and an embedded font subset. Correct text without changing the visible scan.
- Run Tesseract on the web and Android in English, Simplified Chinese, Traditional Chinese or mixed mode. Web users can review download sizes, cancel recognition, reuse resources offline and remove the OCR cache. iOS continues to use Vision.
- Add an opt-in on-device library with folders, search by name, storage estimates, re-editing and deletion. Saved copies include original image metadata and current recognized text. Export important files separately.
- Verify packaged PDF font bytes in both mobile builds and OCR resources in the APK. Preserve the compressed font path through Android packaging.
- Add a built-in example, worksheet, receipt, whiteboard and ID card presets, custom export names and an optional purpose watermark for a two-sided A4 ID sheet.
- Preserve export selection when retaking a page. Lock image edits during OCR, keep corrected text only in saved transcripts and preserve ID sheet resolution even when a byte target cannot be met. Limit automatic downsampling on regular scans to protect document detail.
- Add tests for mixed-language recognition and offline reuse, searchable PDF extraction and placement, local storage, cancellation and ID sheet output. Phone tests use browser profiles and a simulated iOS bridge. Physical devices and personal signing still need validation.

## 0.4.0

- Export selected scan pages as PDF, JPG or PNG in a custom order on the web, Android and iOS. Changing export settings clears obsolete downloads.
- Added sequential iOS Vision OCR with progress, cancellation, retry of unfinished pages and editable text. Copy or export the document as UTF-8 TXT in scan order.
- Fixed the Capacitor Swift bridge declarations that blocked the v0.3.0 IPA build. Android builds retry transient dependency download failures.
- Added browser tests for page selection, cancellation, staged-file cleanup and TXT output using a simulated iOS bridge. Physical device testing and personal signing are pending.

## 0.3.0

- Added Capacitor projects for Android and iOS, system file export and opt-in sharing, and iOS VisionKit scan capture and single-page Vision OCR with text edit, copy and TXT export.
- Added mobile build workflows for an ARM64 unsigned iOS IPA, a signed Android APK, and tagged source with SHA-256 checksums. Documented personal signing with AltStore Classic and SideStore.

- Added FileFree Scan with live camera capture, image import, continuous capture and camera permission fallback.
- Added local document edge detection, manual corner adjustment, projective correction, enhancement filters and before/after preview.
- Added multipage editing, retake, rotation, page sorting, batch filters, PDF paper sizing, image and ZIP output, and system sharing with download fallback.
- Added synthetic scan fixtures and browser tests for camera lifecycle, editing, export and offline use.

## 0.2.0

- Added homepage image compression with 50, 100, 200 and 500 KB presets and a custom target.
- Added a bounded HTML Canvas fallback, touch-friendly file selection, and a manual save action for a prepared ZIP. Released preview URLs when clearing or replacing files.
- Added PDF.js thumbnails, full-page preview, pointer reordering, and selected-page JPG or PNG export. Download the renderer and its resources on demand for later offline use.
- Added static tool landing pages with canonical and Open Graph metadata, a sitemap, and GitHub Issues feedback.
- Expanded browser tests to include the iPhone WebKit profile, camera orientation, transparency, oversized images, PDF rendering and crawler-visible HTML.

## 0.1.0

- Added local JPG, PNG and WebP processing, with batch conversion, target-size compression, resize and before/after comparisons.
- Added PDF merge, split, extraction, page order and rotation, and images-to-PDF export.
- Added EXIF removal, image redaction, ZIP archives and offline app installation.
- Added English and Simplified Chinese, theme preferences, browser and core tests, and GitHub Pages workflows.
