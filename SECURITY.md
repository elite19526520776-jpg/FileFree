# Security

## Supported releases

Security fixes target the latest v0.1.x release while it is the active branch.

## Reporting

Use the GitHub Security tab's private vulnerability reporting option if enabled. Otherwise use a repository maintainer's listed private contact. Include the version, browser, and a synthetic reproducer where possible. Avoid sharing private files or disclosing details in a public issue. Repository owners should enable private reporting when publishing.

## File and deployment boundaries

File inputs and results are untrusted. Workers validate supported signatures, enforce byte and dimension limits, and are terminated on completion, cancellation, navigation or timeout. These limits reduce resource use. Browsers can still run out of memory, and a Worker is not a sandbox for a compromised decoder.

PDF edits copy pages into a fresh document and remove page annotations and additional page actions. This changes links and forms and does not provide a general PDF sanitizer. Open untrusted PDF outputs with an up-to-date viewer. Image redaction overwrites the selected pixels before resizing and exports a newly encoded image.

File bytes stay in volatile browser objects. The static host still receives ordinary HTTP asset requests and may log their connection metadata. Always serve the production build over HTTPS outside localhost. For hosts that support HTTP response headers, also set a Content Security Policy header with `frame-ancestors 'none'`.
