import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PDFDocument } from 'pdf-lib';
import { unzipSync } from 'fflate';
import { addExif, fixturePdf, output, photo, pixels } from './fixtures';

test('home search, categories, bilingual preferences, mobile width and automated accessibility', async ({ page }) => {
  await page.goto('.');
  await expect(page.getByRole('heading', { name: 'Your files stay yours.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Merge PDFs/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Compress images/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'All tools', exact: true }).click();
  await page.getByRole('searchbox').fill('webp');
  await expect(page.getByRole('link', { name: /Convert images/ })).toBeVisible();
  await page.getByRole('searchbox').fill('unavailable-tool');
  await expect(page.getByText(/No matching tools/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map(item => item.id)).toEqual([]);
  await page.getByLabel('Language').selectOption('zh-CN');
  await expect(page.getByRole('heading', { name: '你的文件，由你掌控。' })).toBeVisible();
  await page.getByLabel('主题').selectOption('dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('compresses to an actual byte target, displays comparison and reports impossible target', async ({ page }) => {
  await page.goto('./#tool/compress');
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: await photo(page, 540, 350) });
  await page.getByLabel('Output format').selectOption('image/jpeg');
  await page.getByRole('button', { name: '100 KB' }).click();
  await page.getByRole('button', { name: 'Process files' }).click();
  await expect(page.getByText('Target reached.')).toBeVisible();
  await expect(page.getByRole('img', { name: /Before photo/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /After photo/ })).toBeVisible();
  const jpeg = await output(page);
  expect(jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
  expect(jpeg.length).toBeLessThanOrEqual(100_000);
  await page.getByLabel('Target size (KB)').fill('0.001');
  await page.getByRole('button', { name: 'Process files' }).click();
  await expect(page.getByText(/Target could not be reached/)).toBeVisible();
  expect((await output(page)).length).toBeGreaterThan(1);
});

test('converts and resizes a batch with a unique ZIP entry for each output', async ({ page }) => {
  await page.goto('./#tool/convert');
  const png = await photo(page, 240, 120);
  await page.locator('input[type=file]').setInputFiles(['picture.png', 'picture.jpg'].map(name =>
    ({ name, mimeType: 'image/png', buffer: png })));
  await page.getByLabel('Output format').selectOption('image/webp');
  await page.getByLabel('Width (px)').fill('120');
  await page.getByRole('button', { name: 'Process files' }).click();
  await expect(page.getByText(/120 × 60/)).toHaveCount(2);
  const zip = await output(page, 'Download all as ZIP');
  const entries = unzipSync(zip);
  expect(Object.keys(entries).sort()).toEqual(['picture-filefree-2.webp', 'picture-filefree.webp']);
  for (const bytes of Object.values(entries)) expect(Buffer.from(bytes).toString('ascii', 8, 12)).toBe('WEBP');
});

test('re-encodes EXIF and exports black pixels with keyboard-accessible redaction fields', async ({ page }) => {
  await page.goto('./#tool/metadata');
  const jpeg = addExif(await photo(page, 120, 80, 'image/jpeg'));
  expect(jpeg.includes('FILEFREE-PRIVATE-SAMPLE')).toBe(true);
  await page.locator('input[type=file]').setInputFiles({ name: 'private.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await page.getByRole('button', { name: 'Process files' }).click();
  expect((await output(page)).includes('FILEFREE-PRIVATE-SAMPLE')).toBe(false);
  expect((await output(page)).includes('Exif\0\0')).toBe(false);
  await page.goto('./#tool/redact');
  const png = await photo(page, 120, 80);
  const original = await pixels(page, png, 'image/png', 20, 20);
  expect(original).not.toEqual([0, 0, 0, 255]);
  await page.locator('input[type=file]').setInputFiles({ name: 'private.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByAltText('Image with redaction regions')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Process files' })).toBeDisabled();
  await page.getByLabel('Width (%)').fill('30');
  await page.getByRole('button', { name: 'Add region' }).press('Enter');
  await page.getByRole('button', { name: 'Process files' }).click();
  const redacted = await output(page);
  await expect(page.getByRole('img', { name: /Before/ })).toHaveCount(0);
  expect(await pixels(page, redacted, 'image/png', 20, 20)).toEqual([0, 0, 0, 255]);
  expect(await pixels(page, redacted, 'image/png', 1, 1)).toEqual(await pixels(page, png, 'image/png', 1, 1));
});

test('merges, extracts, splits and organizes real PDF pages', async ({ page }) => {
  await page.goto('./#tool/merge');
  const part = await fixturePdf('one.pdf', 110, 120);
  await page.locator('input[type=file]').setInputFiles([part, await fixturePdf('two.pdf', 210)]);
  await page.getByRole('button', { name: 'Move up two.pdf' }).click();
  await page.getByRole('button', { name: 'Process files' }).click();
  const merged = await output(page);
  expect((await PDFDocument.load(merged)).getPages().map(item => item.getWidth())).toEqual([210, 110, 120]);

  await page.goto('./#tool/split');
  await page.locator('input[type=file]').setInputFiles({ ...part, buffer: merged });
  await expect(page.getByLabel('Pages to export')).toHaveValue('1-3');
  await page.getByLabel('Pages to export').fill('3, 1');
  await page.getByRole('button', { name: 'Process files' }).click();
  expect((await PDFDocument.load(await output(page))).getPages().map(item => item.getWidth())).toEqual([120, 210]);
  await page.getByLabel('One PDF per page').check();
  await page.getByRole('button', { name: 'Process files' }).click();
  const pieces = Object.values(unzipSync(await output(page, 'Download all as ZIP')));
  expect(await Promise.all(pieces.map(async item => (await PDFDocument.load(item)).getPageCount()))).toEqual([1, 1]);

  await page.goto('./#tool/organize');
  await page.locator('input[type=file]').setInputFiles(part);
  await page.getByRole('button', { name: 'Move up Page 2' }).click();
  await page.getByRole('button', { name: 'Rotate clockwise Page 2' }).click();
  await page.getByRole('button', { name: 'Process files' }).click();
  expect((await PDFDocument.load(await output(page))).getPages().map(item => [item.getWidth(), item.getRotation().angle]))
    .toEqual([[120, 90], [110, 0]]);
});

test('creates an images-to-PDF document with one page per image', async ({ page }) => {
  await page.goto('./#tool/photoPdf');
  const image = await photo(page);
  await page.locator('input[type=file]').setInputFiles(['one.png', 'two.png'].map(name => ({ name, mimeType: 'image/png', buffer: image })));
  await page.getByRole('button', { name: 'Process files' }).click();
  expect((await PDFDocument.load(await output(page))).getPageCount()).toBe(2);
});

test('rejects disguised inputs and cancels a worker without leaving a download', async ({ page }) => {
  await page.goto('./#tool/compress');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('<script>spoof</script>') });
  await page.getByRole('button', { name: 'Process files' }).click();
  await expect(page.getByRole('alert')).toHaveText(/file content does not match/);
  const png = await photo(page, 750, 500);
  await page.locator('input[type=file]').setInputFiles({ name: 'input.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('Target size (KB)').fill('0.001');
  await page.getByRole('button', { name: 'Process files' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByText('Task cancelled.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
});

test('subpath PWA serves uncached tool code after going offline and keeps file bytes off the network', async ({ page, context }) => {
  const requests: { method: string; url: string }[] = [];
  context.on('request', request => requests.push({ method: request.method(), url: request.url() }));
  await page.goto('.');
  await expect(page.getByText('Ready to use offline')).toBeVisible();
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/filefree/manifest.webmanifest');
  const app = await page.evaluate(async () => {
    const response = await fetch('manifest.webmanifest');
    return { manifest: await response.json(), scope: (await navigator.serviceWorker.ready).scope };
  });
  expect(app.manifest).toMatchObject({ start_url: './', display: 'standalone' });
  expect(app.scope).toMatch(/\/filefree\/$/);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('link', { name: /Create a ZIP/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'secret.txt', mimeType: 'text/plain', buffer: Buffer.from('local-only-secret') });
  await page.getByRole('button', { name: 'Process files' }).click();
  expect(Buffer.from(unzipSync(await output(page))['secret.txt']!).toString()).toBe('local-only-secret');
  expect(requests.filter(request => !request.url.startsWith('blob:')).every(request =>
    request.method === 'GET' && request.url.startsWith('http://127.0.0.1:4173/filefree/') && !request.url.includes('secret'))).toBe(true);
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['filefree:language', 'filefree:theme']);
});

test('supports dropped files and pointer-drawn redaction regions', async ({ page }) => {
  await page.goto('./#tool/redact');
  const png = await photo(page, 200, 120);
  const transfer = await page.evaluateHandle(base64 => {
    const data = new DataTransfer();
    const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
    data.items.add(new File([bytes], 'drop.png', { type: 'image/png' }));
    return data;
  }, png.toString('base64'));
  await page.locator('.drop-zone').dispatchEvent('drop', { dataTransfer: transfer });
  const image = page.getByAltText('Image with redaction regions');
  await expect(image).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  const bounds = (await image.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width * .2, bounds.y + bounds.height * .2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * .5, bounds.y + bounds.height * .55, { steps: 3 });
  await page.mouse.up();
  await expect(page.getByText('Redaction regions (1)')).toBeVisible();
  await page.getByRole('button', { name: 'Process files' }).click();
  expect(await pixels(page, await output(page), 'image/png', 65, 50)).toEqual([0, 0, 0, 255]);
});

test('does not log numeric values contained in PDF parser diagnostics', async ({ page }) => {
  await page.goto('./#tool/split');
  const logs: string[] = [];
  page.on('console', message => logs.push(message.text()));
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  const raw = Buffer.from(await pdf.save({ useObjectStreams: false }));
  const marker = raw.indexOf('xref');
  const privateValue = '987654321012345678987654321';
  const input = Buffer.concat([raw.subarray(0, marker), Buffer.from('99 0 obj\n' + privateValue + '\nendobj\n\n'), raw.subarray(marker)]);
  await page.locator('input[type=file]').setInputFiles({ name: 'private.pdf', mimeType: 'application/pdf', buffer: input });
  await expect(page.getByLabel('Pages to export')).toHaveValue('1');
  expect(logs.some(message => message.includes(privateValue))).toBe(false);
});
