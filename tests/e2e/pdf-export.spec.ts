import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';
import { fixturePdf, output } from './fixtures';

test('exports the selected pages as PNG in a ZIP and can export a higher-resolution JPG', async ({ page }) => {
  await page.goto('./tools/pdf-to-image/');
  await page.locator('input[type=file]').setInputFiles(await fixturePdf('source.pdf', 200, 300, 400));
  await expect(page.getByLabel('Pages to export')).toHaveValue('1-3');
  await page.getByLabel('Pages to export').fill('3, 1');
  await page.getByLabel('Image resolution (long edge)').selectOption('720');
  await page.getByRole('button', { name: 'Process files' }).click();
  const zip = unzipSync(await output(page, 'Download all as ZIP'));
  expect(Object.keys(zip)).toEqual(['source-page-3.png', 'source-page-1.png']);
  for (const raster of Object.values(zip)) {
    const data = Buffer.from(raster);
    expect(data.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(Math.max(data.readUInt32BE(16), data.readUInt32BE(20))).toBe(720);
  }

  await page.getByLabel('Pages to export').fill('1');
  await page.getByLabel('Output format').selectOption('image/jpeg');
  await page.getByLabel('Image resolution (long edge)').selectOption('1440');
  await page.getByRole('button', { name: 'Process files' }).click();
  await expect(page.getByText('720 × 1440')).toBeVisible();
  const jpg = await output(page);
  expect(jpg.subarray(0, 2).toString('hex')).toBe('ffd8');
});