import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { downloaded, output, photo } from './fixtures';

async function open(page: Page) {
  await page.getByRole('button', { name: 'Quick workflows' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Quick workflows' });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function addPages(page: Page) {
  await page.locator('input[type=file]').first().setInputFiles([
    { name: 'sensitive-A.png', mimeType: 'image/png', buffer: await photo(page, 360, 240) },
    { name: 'sensitive-B.png', mimeType: 'image/png', buffer: await photo(page, 240, 360) },
  ]);
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible();
}

test.describe('workflow recovery', () => {
  test.use({ serviceWorkers: 'block' });
  test('cancels a stalled model download, then exports without OCR or working storage', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get: () => { throw new DOMException('Disabled', 'SecurityError'); },
    }));
    await page.goto('tools/scan/');
    await addPages(page);
    const dialog = await open(page);
    await expect(dialog.getByRole('button', { name: 'Save preset' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Searchable contract' }).click();
    let release: () => void = () => {};
    const wait = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/ocr-assets/**', async route => { await wait; await route.abort(); });
    const pending = page.waitForRequest('**/ocr-assets/**');
    await dialog.getByRole('button', { name: /Download & run/ }).click();
    await pending;
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    release();
    await expect(dialog.getByText('Task cancelled.')).toBeVisible();
    await dialog.getByRole('button', { name: 'HD worksheet' }).click();
    await dialog.getByRole('button', { name: 'Run workflow' }).click();
    expect((await PDFDocument.load(await output(page))).getPageCount()).toBe(2);
  });
});

test('saves a local preset, reuses it offline on selected pages and deletes it', async ({ page, context }) => {
  await page.goto('tools/scan/');
  await expect(page.getByText('Ready to use offline')).toBeVisible();
  const dialog = await open(page);
  const run = dialog.getByRole('button', { name: 'Run workflow' });
  await expect(run).toBeDisabled();
  await dialog.getByLabel('PDF paper size').selectOption('a5');
  const save = dialog.getByRole('button', { name: 'Save preset' });
  await save.click();
  await dialog.getByLabel('Preset name').fill('Class notes');
  await save.click();
  await expect(dialog.getByText('Preset saved.')).toBeVisible();
  await save.click();
  await dialog.getByLabel('Preset name').fill('class NOTES');
  await save.click();
  await expect(dialog.getByText('Choose a different preset name.')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await addPages(page);
  await page.getByLabel('Pages to export').fill('2');
  await open(page);
  await dialog.getByLabel('My presets').selectOption('Class notes');
  await expect(dialog.getByLabel('PDF paper size')).toHaveValue('a5');
  await run.click();
  await expect(page.getByRole('heading', { name: 'Workflow result' })).toBeVisible();
  const pdf = await PDFDocument.load(await output(page));
  expect(pdf.getPageCount()).toBe(1);
  expect(pdf.getPage(0).getHeight()).toBeCloseTo(595.28);
  await expect(page.getByLabel('Pages to export')).toHaveValue('2');
  await expect(page.getByLabel('PDF paper size')).toHaveValue('a4');
  await open(page);
  await dialog.getByLabel('My presets').selectOption('Class notes');
  await dialog.getByRole('button', { name: 'Delete preset' }).click();
  await dialog.getByRole('button', { name: 'Delete preset' }).last().click();
  await expect(dialog.getByText('Preset deleted.')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('filefree-workflows')))).toEqual([]);
});

test('exports ordered photo ZIP and rejects invalid targets on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 610 });
  await page.goto('tools/scan/');
  await addPages(page);
  await page.getByLabel('Pages to export').fill('2,1');
  const dialog = await open(page);
  await dialog.getByRole('button', { name: '200 KB photos' }).click();
  const run = dialog.getByRole('button', { name: 'Run workflow' });
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole('spinbutton').fill('0');
  await expect(run).toBeDisabled();
  await dialog.getByRole('spinbutton').fill('100');
  await run.click();
  const files = Object.values(unzipSync(await output(page, 'Download all as ZIP')));
  expect(files).toHaveLength(2);
  for (const bytes of files) {
    expect(bytes.length).toBeLessThanOrEqual(100000);
    expect(Array.from(bytes.slice(0, 2))).toEqual([255, 216]);
  }
  const { imageInfo } = await import('../../src/core/validation');
  const [first, second] = files.map(bytes => imageInfo(Uint8Array.from(bytes).buffer));
  expect(first!.height).toBeGreaterThan(first!.width);
  expect(second!.width).toBeGreaterThan(second!.height);
});

test('exports and imports a portable preset backup without document data', async ({ page }) => {
  await page.goto('tools/scan/');
  const dialog = await open(page);
  await dialog.getByLabel('PDF paper size').selectOption('a5');
  await dialog.getByRole('button', { name: 'Save preset' }).click();
  await dialog.getByLabel('Preset name').fill('Portable notes');
  await dialog.getByRole('button', { name: 'Save preset' }).click();
  await expect(dialog.getByText('Preset saved.')).toBeVisible();
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export presets' }).click();
  const bytes = await downloaded(await pending);
  const json = bytes.toString('utf8');
  expect(json).toContain('Portable notes');
  expect(json).not.toMatch(/watermark|private|sensitive|transcript/i);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const fresh = await open(page);
  await fresh.locator('input[type=file]').setInputFiles({ name: 'presets.json', mimeType: 'application/json', buffer: bytes });
  await expect(fresh.getByText('Presets imported.')).toBeVisible();
  await fresh.getByLabel('My presets').selectOption('Portable notes');
  await expect(fresh.getByLabel('PDF paper size')).toHaveValue('a5');
});

test('requires a fresh purpose and excludes ID data and output names from storage', async ({ page }) => {
  await page.goto('tools/scan/');
  await page.getByRole('button', { name: 'ID card', exact: true }).click();
  await addPages(page);
  await page.getByLabel('File name', { exact: true }).fill('private-name');
  const dialog = await open(page);
  const run = dialog.getByRole('button', { name: 'Run workflow' });
  await expect(run).toBeDisabled();
  await expect(dialog.getByLabel('Output format')).toBeDisabled();
  await dialog.getByLabel('Purpose watermark').fill('PRIVATE USE');
  const save = dialog.getByRole('button', { name: 'Save preset' });
  await save.click();
  await dialog.getByLabel('Preset name').fill('Two sides');
  await save.click();
  const info = await page.evaluate(() => JSON.stringify(localStorage));
  expect(info).toContain('Two sides');
  expect(info).not.toMatch(/private|sensitive|watermark/i);
  await expect(dialog.getByLabel('Purpose watermark')).toHaveValue('PRIVATE USE');
  await run.click();
  expect((await PDFDocument.load(await output(page))).getPageCount()).toBe(1);
  await expect(page.getByText('private-name.pdf')).toBeVisible();
});

test('runs selected-page OCR only after consent and embeds recognizable Chinese text', async ({ page }) => {
  test.setTimeout(90000);
  let requests = 0;
  page.on('request', req => { if (req.url().includes('/ocr-assets/')) requests++; });
  await page.goto('tools/scan/');
  await page.getByRole('button', { name: 'Try a sample' }).click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (1)' })).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles('tests/e2e/samples/chinese.png');
  await page.getByLabel('Pages to export').fill('2');
  const dialog = await open(page);
  await dialog.getByRole('button', { name: 'Searchable contract' }).click();
  const consent = dialog.getByRole('button', { name: /Download & run.*9.2 MB/ });
  await expect(consent).toBeEnabled();
  expect(requests).toBe(0);
  await consent.click();
  await expect(dialog).toHaveCount(0, { timeout: 40000 });
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = getDocument({ data: new Uint8Array(await output(page)), verbosity: 0 });
  try {
    const pdf = await doc.promise;
    expect(pdf.numPages).toBe(1);
    const content = await (await pdf.getPage(1)).getTextContent();
    const text = content.items.flatMap(item => 'str' in item ? [item.str] : []).join('');
    expect(text).toContain('中文文档测试');
    expect(text).not.toContain('Forest survey');
  } finally { await doc.destroy(); }
  await expect(page.locator('textarea')).toHaveCount(0);
});
