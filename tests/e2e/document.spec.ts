import { expect, test } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { fixturePdf, output } from './fixtures';

test('imports selected PDF pages safely, preserving order and full-page proportions', async ({ page }) => {
  await page.goto('tools/scan/');
  const pdf = await fixturePdf('class.pdf', 200, 300, 520);
  const choose = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import PDF' }).click();
  await (await choose).setFiles(pdf);
  const dialog = page.getByRole('dialog', { name: 'Import PDF' });
  const range = dialog.getByLabel('Pages to import');
  await expect(range).toHaveValue('1-3');
  await range.fill('4');
  const commit = dialog.getByRole('button', { name: 'Add pages' });
  await expect(commit).toBeDisabled();
  await range.fill('3, 1');
  await commit.click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible({ timeout: 12000 });
  await page.getByLabel('PDF paper size').selectOption('original');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  const result = await PDFDocument.load(await output(page));
  expect(result.getPageCount()).toBe(2);
  const [a, b] = result.getPages();
  expect(a!.getWidth() / a!.getHeight()).toBeCloseTo(1.3);
  expect(b!.getWidth() / b!.getHeight()).toBeCloseTo(.5);
  const input = page.locator('input[accept*="application/pdf"]');
  await input.setInputFiles({ ...pdf, buffer: Buffer.from('%PDF-1.7\nincomplete') });
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).last().click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible();
});

test('ID mode composites two sides and a permanent purpose mark onto one A4 sheet', async ({ page }) => {
  await page.goto('tools/scan/');
  await page.getByRole('button', { name: 'ID card' }).click();
  const input = page.locator('input[type=file]').first();
  for (const [index, color] of ['#93ebbb', '#90cdf4'].entries()) {
    const data = await page.evaluate(fill => {
      const canvas = document.createElement('canvas');
      canvas.width = 560;
      canvas.height = 350;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, 560, 350);
      return canvas.toDataURL().split(',')[1]!;
    }, color);
    await input.setInputFiles({ name: 'side.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
    await expect(page.getByRole('heading', { name: 'Scanned pages (' + (index + 1) + ')' })).toBeVisible();
    if (!index) await expect(page.getByRole('button', { name: 'Export scans', exact: true })).toBeDisabled();
  }
  await page.getByLabel('Purpose watermark').fill('SAMPLE ONLY');
  await page.getByLabel('File name', { exact: true }).fill('proof/01');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  await expect(page.getByText('proof_01.pdf')).toBeVisible();
  const result = await PDFDocument.load(await output(page));
  expect(result.getPageCount()).toBe(1);
  const sheet = result.getPage(0);
  expect(sheet.getWidth()).toBeCloseTo(595.28);
  expect(sheet.getHeight()).toBeCloseTo(841.89);
  const objects = sheet.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  expect(objects.keys()).toHaveLength(1);
  const image = objects.lookup(objects.keys()[0]!);
  if (!(image instanceof PDFRawStream)) throw new Error('Expected one embedded JPEG');
  const samples = await page.evaluate(async encoded => {
    const blob = new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], { type: 'image/jpeg' });
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [800, 1600].map(y => {
      const data = ctx.getImageData(600, y - 100, 480, 200).data;
      let mark = 0;
      for (let n = 0; n < data.length; n += 4) if (data[n + 1]! < 172) mark++;
      return { green: data[1]!, blue: data[2]!, mark };
    });
  }, Buffer.from(image.contents).toString('base64'));
  expect(samples[0]!.green).toBeGreaterThan(samples[0]!.blue);
  expect(samples[1]!.green).toBeLessThan(samples[1]!.blue);
  for (const side of samples) expect(side.mark).toBeGreaterThan(100);
  await page.getByLabel('PDF target (KB)').fill('0.001');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  await expect(page.getByText('The export exceeds the target size. Try a larger target.')).toBeVisible();
  const constrained = await PDFDocument.load(await output(page));
  const resources = constrained.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  const retained = resources.lookup(resources.keys()[0]!);
  if (!(retained instanceof PDFRawStream)) throw new Error('Expected an embedded card sheet');
  const dimensions = await page.evaluate(async encoded => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))],
      { type: 'image/jpeg' }));
    try { return [bitmap.width, bitmap.height]; } finally { bitmap.close(); }
  }, Buffer.from(retained.contents).toString('base64'));
  expect(dimensions).toEqual([1697, 2400]);
  await page.getByRole('button', { name: 'Clear files' }).click();
  await expect(page.getByLabel('Purpose watermark')).toHaveCount(0);
});

test('fits the scanner, preferences and export controls at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto('tools/scan/');
  await page.getByRole('button', { name: 'Try a sample' }).click();
  await expect(page.getByRole('button', { name: 'Export scans', exact: true })).toBeVisible();
  for (const language of ['en', 'zh-CN']) {
    await page.getByLabel('Language', { exact: true }).selectOption(language);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});

test('applies the selected preset to new photos and preserves earlier page edits', async ({ page }) => {
  await page.goto('tools/scan/');
  const input = page.locator('input[type=file]').first();
  for (const [mode, filter] of [['Worksheet', 'Remove shadows'], ['Receipt', 'Text enhance'], ['Whiteboard', 'Color document']] as const) {
    await page.getByRole('button', { name: mode, exact: true }).click();
    await input.setInputFiles('tests/e2e/samples/chinese.png');
    await expect(page.locator('.scan-page-list > li').last()).toContainText(filter);
    if (mode === 'Receipt') await expect(page.getByLabel('PDF paper size')).toHaveValue('original');
  }
  await expect(page.locator('.scan-page-list > li').first()).toContainText('Remove shadows');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
