import { expect, test } from '@playwright/test';
import { PDFDocument, rgb } from 'pdf-lib';
import { output } from './fixtures';

async function coloredPdf() {
  const pdf = await PDFDocument.create();
  for (const [index, width] of Array.from({ length: 24 }, (_, i) => 120 + i).entries()) {
    const page = pdf.addPage([width, 270]);
    page.drawRectangle({ x: 0, y: 0, width, height: 270, color: rgb(index % 2, 0.2, 0.4) });
  }
  return { name: 'colored.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

test('renders visible PDF thumbnails, previews a page and reorders the exported PDF', async ({ page }) => {
  await page.goto('./#tool/organize');
  await page.locator('input[type=file]').setInputFiles(await coloredPdf());
  const firstRender = page.locator('[data-pdf-page="0"] canvas[data-rendered="true"]');
  await expect(firstRender).toBeVisible();
  expect(await page.locator('.pdf-thumb canvas').count()).toBeLessThan(12);
  await page.getByRole('button', { name: 'Preview page Page 2', exact: true }).click();
  const preview = page.locator('.pdf-preview canvas[data-rendered="true"]');
  await expect(preview).toBeVisible();
  expect(await preview.evaluate((canvas: HTMLCanvasElement) =>
    Array.from(canvas.getContext('2d')!.getImageData(10, 10, 1, 1).data))).toEqual([255, 51, 102, 255]);
  await page.getByRole('button', { name: 'Close preview' }).click();

  const handle = await page.getByRole('button', { name: 'Drag to move Page 2', exact: true }).boundingBox();
  const target = await page.locator('[data-pdf-page="0"]').boundingBox();
  await page.mouse.move(handle!.x + 10, handle!.y + 14);
  await page.mouse.down();
  await page.mouse.move(target!.x + 12, target!.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.pdf-pages > li').first()).toHaveAttribute('data-pdf-page', '1');
  await page.getByRole('button', { name: 'Rotate clockwise Page 2', exact: true }).click();
  await page.getByRole('button', { name: 'Process files' }).click();
  const pdf = await PDFDocument.load(await output(page));
  expect(pdf.getPage(0).getWidth()).toBe(121);
  expect(pdf.getPage(0).getRotation().angle).toBe(90);
});

test('caches the PDF preview engine on demand and reuses it offline', async ({ page, context }) => {
  await page.goto('.');
  await expect(page.getByText('Ready to use offline')).toBeVisible();
  const cachedRuntime = () => page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys.find(key => key.startsWith('filefree:'))!);
    return (await cache.keys()).some(request => /pdf\.worker\.min-.*\.mjs$/.test(request.url));
  });
  expect(await cachedRuntime()).toBe(false);
  await page.getByRole('link', { name: /Organize PDF/ }).click();
  const pdf = await coloredPdf();
  await page.locator('input[type=file]').setInputFiles(pdf);
  await expect(page.locator('.pdf-thumb canvas[data-rendered="true"]').first()).toBeVisible();
  await expect.poll(cachedRuntime).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('input[type=file]').setInputFiles(pdf);
  await expect(page.locator('.pdf-thumb canvas[data-rendered="true"]').first()).toBeVisible();
});
