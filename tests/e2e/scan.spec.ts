import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { unzipSync } from 'fflate';
import { output } from './fixtures';

async function documentImage(page: Page, width: number, height: number, name: string) {
  const png = await page.evaluate(({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#304159';
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    ctx.moveTo(width * .2, height * .12);
    ctx.lineTo(width * .81, height * .19);
    ctx.lineTo(width * .9, height * .88);
    ctx.lineTo(width * .11, height * .82);
    ctx.closePath();
    const paper = ctx.createLinearGradient(0, 0, width, 0);
    paper.addColorStop(0, '#a19d89');
    paper.addColorStop(1, '#fbfaf5');
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.fillStyle = '#283c42';
    for (let line = 0; line < 4; line++) ctx.fillRect(width * .27, (height * .3) + (line * height * .105), width * .42, 3);
    ctx.fillStyle = '#a92534';
    ctx.fillRect(width * .61, height * .66, width * .12, height * .07);
    return canvas.toDataURL().split(',')[1]!;
  }, { width, height });
  return { name, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}

test('edits, previews, reorders and exports a multi-page document and ZIP', async ({ page }) => {
  await page.goto('.');
  await page.getByRole('link', { name: 'FileFree Scan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'FileFree Scan' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const first = await documentImage(page, 420, 260, 'landscape.png');
  const second = await documentImage(page, 260, 420, 'portrait.png');
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles([first, second]);
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit page 1', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Edit page' });
  await expect(editor.getByText('Review the detected corners before exporting.')).toBeVisible();
  const outline = editor.locator('polygon');
  const corners = await outline.getAttribute('points');
  await editor.getByRole('button', { name: 'Top left corner' }).press('ArrowRight');
  await expect(outline).not.toHaveAttribute('points', corners!);
  await editor.getByRole('button', { name: 'Undo adjustment' }).click();
  await expect(outline).toHaveAttribute('points', corners!);
  await editor.getByRole('combobox', { name: 'Filter', exact: true }).selectOption('scanShadow');
  await editor.getByRole('button', { name: 'Compare', exact: true }).click();
  const after = editor.getByRole('img', { name: 'After' });
  await expect(after).toBeVisible();
  const preview = await after.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]);
  expect(preview[0]).toBeLessThan(420);
  await editor.getByRole('button', { name: 'Save edits' }).click();

  const rows = page.locator('.scan-page-list > li');
  const portraitId = await rows.nth(1).getAttribute('data-scan-page');
  const handle = page.getByRole('button', { name: 'Drag page Page 2', exact: true });
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  const to = (await rows.first().boundingBox())!;
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(to.x + 13, to.y + 14, { steps: 5 });
  await page.mouse.up();
  await expect(rows.first()).toHaveAttribute('data-scan-page', portraitId!);

  await page.getByLabel('PDF paper size').selectOption('a5');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  const pdf = await PDFDocument.load(await output(page));
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo(419.53);
  expect(pdf.getPage(1).getWidth()).toBeCloseTo(595.28);

  await page.getByLabel('Pages to export').fill('2');
  await page.getByRole('button', { name: 'Rescan page 2' }).click();
  await input.setInputFiles(second);
  await expect(page.getByText('Page selected for retake')).toHaveCount(0);
  await expect(page.getByLabel('Pages to export')).toHaveValue('2');
  await page.getByLabel('Pages to export').clear();
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible();
  await page.getByRole('button', { name: 'Rotate page 2' }).click();
  await page.getByRole('combobox', { name: 'Filter', exact: true }).selectOption('scanGray');
  await page.getByRole('button', { name: 'Apply filter to all pages' }).click();
  await expect(rows.last()).toContainText('Grayscale · 90°');

  await page.getByLabel('Output format').selectOption('image/png');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  const images = unzipSync(await output(page, 'Download all as ZIP'));
  expect(Object.keys(images)).toEqual(['scan-1.png', 'scan-2.png']);
  const [one, two] = Object.values(images).map(image => Buffer.from(image));
  expect(one!.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(one!.readUInt32BE(16)).toBeLessThan(one!.readUInt32BE(20));
  expect(two!.readUInt32BE(16)).toBeGreaterThan(two!.readUInt32BE(20));
});

test('exports scan ranges in order and clears obsolete downloads', async ({ page }) => {
  await page.goto('tools/scan/');
  await page.locator('input[type=file]').first().setInputFiles([
    await documentImage(page, 420, 260, 'landscape.png'),
    await documentImage(page, 260, 420, 'portrait.png'),
  ]);
  const range = page.getByLabel('Pages to export');
  const submit = page.getByRole('button', { name: 'Export scans', exact: true });
  await range.fill('2-3');
  await expect(submit).toBeDisabled();
  await expect(range).toHaveAttribute('aria-invalid', 'true');
  await range.fill('2，1,2');
  await submit.click();
  const pdf = await PDFDocument.load(await output(page));
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPage(0).getHeight()).toBeGreaterThan(pdf.getPage(0).getWidth());
  expect(pdf.getPage(1).getHeight()).toBeLessThan(pdf.getPage(1).getWidth());
  await range.fill('2');
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
  await page.getByLabel('Output format').selectOption('image/png');
  await submit.click();
  const image = await output(page);
  expect(image.readUInt32BE(16)).toBeLessThan(image.readUInt32BE(20));
  await page.getByRole('button', { name: 'Move up Page 2' }).click();
  await expect(range).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
});

test('handles denied camera permissions and damaged or oversized images', async ({ page }) => {
  await page.addInitScript(() => {
    const media = {
      getUserMedia: async () => {
        Reflect.set(window, 'cameraCalls', (Reflect.get(window, 'cameraCalls') ?? 0) + 1);
        throw new DOMException('Test denied', 'NotAllowedError');
      },
    };
    Object.defineProperty(navigator, 'mediaDevices', { value: media, configurable: true });
  });
  await page.goto('./tools/scan/');
  expect(await page.evaluate(() => Reflect.get(window, 'cameraCalls') ?? 0)).toBe(0);
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.getByText(/Camera unavailable/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use system camera' })).toBeVisible();
  await expect(page.locator('input[capture]')).toHaveAttribute('capture', 'environment');
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not image data') });
  await expect(page.getByText(/file content does not match/i)).toBeVisible();
  const oversize = await documentImage(page, 220, 300, 'oversize.png');
  oversize.buffer.writeUInt32BE(10000, 16);
  await input.setInputFiles(oversize);
  await expect(page.getByText(/8,192 pixels/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Scanned pages (0)' })).toBeVisible();
  const plain = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#eee';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL().split(',')[1]!;
  });
  await input.setInputFiles({ name: 'plain.png', mimeType: 'image/png', buffer: Buffer.from(plain, 'base64') });
  await page.getByRole('button', { name: 'Edit page 1', exact: true }).click();
  await expect(page.getByText(/No confident edges found/)).toBeVisible();
  const corners = await page.locator('.scan-picture polygon').getAttribute('points');
  await page.getByRole('button', { name: 'Bottom right corner' }).press('ArrowLeft');
  await expect(page.locator('.scan-picture polygon')).not.toHaveAttribute('points', corners!);
});

test('imports and exports on an offline Pages subpath', async ({ page, context }) => {
  await page.goto('.');
  await expect(page.getByText('Ready to use offline')).toBeVisible();
  const input = await documentImage(page, 240, 320, 'offline.png');
  await context.setOffline(true);
  await page.getByRole('link', { name: 'FileFree Scan', exact: true }).click();
  await page.locator('input[type=file]').first().setInputFiles(input);
  await page.getByRole('spinbutton', { name: 'PDF target (KB)' }).fill('0.001');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  await expect(page.getByText(/exceeds the target size/)).toBeVisible();
  const bytes = await output(page);
  expect(bytes.length).toBeGreaterThan(1);
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPageCount()).toBe(1);
  const objects = doc.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  const image = objects.lookup(objects.keys()[0]!);
  if (!(image instanceof PDFRawStream)) throw new Error('Missing page image');
  expect(image.dict.lookup(PDFName.of('Height'), PDFNumber).asNumber()).toBeGreaterThan(150);
});

test('passes exported files to system share or download and revokes cleared thumbnail URLs', async ({ page }) => {
  await page.addInitScript(() => {
    const data = { shareAllowed: true, shared: [] as string[], revoked: [] as string[] };
    Reflect.set(window, 'scanShareFixture', data);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = value => { data.revoked.push(value); revoke(value); };
    Object.defineProperty(navigator, 'canShare', { value: () => data.shareAllowed });
    Object.defineProperty(navigator, 'share', { value: async (payload: { files: File[] }) => {
      data.shared = payload.files.map(file => file.name + '|' + file.type);
    } });
  });
  await page.goto('./tools/scan/');
  await page.locator('input[type=file]').first().setInputFiles(await documentImage(page, 300, 400, 'share.png'));
  await expect(page.getByRole('heading', { name: 'Scanned pages (1)' })).toBeVisible();
  const thumbnail = await page.locator('.scan-thumb img').getAttribute('src');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'scanShareFixture').shared))
    .toEqual(['filefree-scan.pdf|application/pdf']);
  await page.evaluate(() => { Reflect.get(window, 'scanShareFixture').shareAllowed = false; });
  const bytes = await output(page, 'Share files');
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  await page.getByRole('button', { name: 'Clear files' }).click();
  expect(thumbnail).toMatch(/^blob:/);
  await expect.poll(() => page.evaluate(url => Reflect.get(window, 'scanShareFixture').revoked.includes(url), thumbnail)).toBe(true);
});
