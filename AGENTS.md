# FileFree repository guide

- Use Node.js 22.13+ or 24+ and install with `npm ci`.
- Keep file processing in `src/core`; call CPU-heavy functions through `src/work` from the UI.
- Keep both `src/i18n.ts` catalogs complete and avoid exposing parser exception text.
- Preserve content signature checks, batch limits, worker teardown, URL revocation and local-only processing.
- Use synthetic fixtures. Verify binary output and Windows-safe download names.
- Run lint, type checking, Vitest, the production build and Playwright before submitting changes.
- Preserve legacy hash links and test static paths with a non-root BASE_PATH for deployment changes.
