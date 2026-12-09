# Contributing

Use Node.js 22.13+ (22.x LTS) or 24+, and npm. Run `npm ci` from the project root.

```sh
npm run dev
npm run lint
npm run typecheck
npm run test:coverage
npx playwright install chromium webkit
npm run test:e2e
```

Use generated files for bug reports and tests. Include the browser, OS, tool, settings, and expected output. Review [SECURITY.md](SECURITY.md) before sharing a vulnerability.

When adding a tool, keep file operations in `src/core/`, add a typed worker job, update both catalogs in `src/i18n.ts`, and test the result bytes as well as the screen flow. Audit and document the license for any new production dependency. Keep dependencies exact and commit the updated lockfile with dependency changes.

Open a focused PR with actual test output and note any browser limitations or UI changes. Contributions are licensed under MIT. See the [Code of Conduct](CODE_OF_CONDUCT.md).
