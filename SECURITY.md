# Security

## Supported releases

Security fixes target the latest published release.

## Reporting

Use the GitHub Security tab's private vulnerability reporting option if enabled. Otherwise use a repository maintainer's listed private contact. Include the version, browser, and a synthetic reproducer where possible. Avoid sharing private files or disclosing details in a public issue. Repository owners should enable private reporting when publishing.

## File and deployment boundaries

File inputs and results are untrusted. Workers validate supported signatures, enforce byte and dimension limits, and are terminated on completion, cancellation, navigation or timeout. These limits reduce resource use. Browsers can still run out of memory, and a Worker is not a sandbox for a compromised decoder.

PDF edits copy pages into a fresh document and remove page annotations and additional page actions. This changes links and forms and does not provide a general PDF sanitizer. Open untrusted PDF outputs with an up-to-date viewer. Image redaction overwrites the selected pixels before resizing and exports a newly encoded image.

The scanner requests camera access only after the user actively starts it, requests no audio and stops tracks when the page is hidden or the user leaves. A scan session keeps original files, previews and edits in memory. Export is local. Selecting system share hands the exported files to the operating system's share sheet for the user's chosen destination.

Browser sessions normally hold files in memory. Explicitly saved copies in IndexedDB include original image data, possible EXIF, edit parameters and current OCR text. They are unencrypted. Use a dedicated origin and a trusted browser profile. Paths on a shared origin are not a security boundary. Cropping, correcting OCR text or applying a watermark to an export does not remove information from saved originals. Searchable PDFs include an invisible, extractable text layer. Review both layers before sharing.

Preset names and settings use unencrypted local storage. Avoid sensitive names. The preset serializer allowlists output, filter, paper, language, quality and target size. It omits source files, OCR text, watermark content and export names. Saved presets and saved scans have separate deletion controls. Preset backup files contain only validated settings in a versioned JSON envelope. Imports enforce a 128 KiB limit, reject malformed bundles and duplicate names, and never execute imported content.

Web OCR downloads static engine and language files from the same site after consent and verifies their hashes against the build manifest. Clearing those resources leaves the library intact. Browser caches, site data and local copies may be lost.

Native builds use app-private temporary storage for handoff to the web UI, iOS OCR, system export and explicit sharing. Cache cleanup runs after use or on a later app start; system file providers and recipients retain the copies the user exports. The static host still receives ordinary HTTP asset requests and may log their connection metadata. Always serve the production build over HTTPS outside localhost. For hosts that support HTTP response headers, also set a Content Security Policy header with `frame-ancestors 'none'`.
