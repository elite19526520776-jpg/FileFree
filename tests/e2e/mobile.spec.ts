import { expect, test } from '@playwright/test';
import { output, photo, pixels } from './fixtures';

function rotatedJpeg(jpeg: Buffer) {
  // Little endian EXIF, orientation 6 (rotate the stored bitmap clockwise).
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
  return Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
}

test('opens the native file chooser, respects photo orientation and downloads the result', async ({ page }) => {
  await page.goto('.');
  const chooser = page.waitForEvent('filechooser');
  const choose = page.getByRole('button', { name: 'Choose files' });
  if (test.info().project.use.hasTouch) await choose.tap();
  else await choose.click();
  const rotated = rotatedJpeg(await photo(page, 90, 50, 'image/jpeg'));
  await (await chooser).setFiles({ name: 'camera.jpg', mimeType: 'image/jpeg', buffer: rotated });
  await page.getByRole('button', { name: 'Compress images', exact: true }).click();
  await expect(page.getByText(/50 × 90/)).toBeVisible();
  expect((await output(page)).subarray(0, 2).toString('hex')).toBe('ffd8');
});

test('falls back to HTML canvas, preserves PNG alpha and revokes preview URLs when cleared', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class { constructor() { throw new Error('Worker unavailable'); } } as unknown as typeof Worker;
    const revoked: string[] = [];
    Reflect.set(window, 'revokedFileFreeUrls', revoked);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = address => { revoked.push(address); revoke(address); };
  });
  await page.goto('./#tool/convert');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 30;
    const context = canvas.getContext('2d')!;
    context.fillRect(10, 10, 10, 10);
    return canvas.toDataURL().split(',')[1]!;
  });
  await page.locator('input[type=file]').setInputFiles({ name: 'transparent.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.getByLabel('Output format').selectOption('image/png');
  await page.getByRole('button', { name: 'Process files' }).click();
  expect(await pixels(page, await output(page), 'image/png', 0, 0)).toEqual([0, 0, 0, 0]);
  const after = page.getByRole('img', { name: /After transparent/ });
  await expect(after).toBeVisible();
  const url = await after.getAttribute('src');
  await page.getByRole('button', { name: 'Clear files' }).click();
  await expect(after).toHaveCount(0);
  expect(url).toMatch(/^blob:/);
  await expect.poll(() => page.evaluate(address =>
    (Reflect.get(window, 'revokedFileFreeUrls') as string[]).includes(address!), url)).toBe(true);
});

test('rejects oversized image dimensions and file bytes before decoding', async ({ page }) => {
  await page.goto('./#tool/compress');
  const png = await photo(page);
  png.writeUInt32BE(9000, 16);
  await page.locator('input[type=file]').setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Process files' }).click();
  await expect(page.getByRole('alert')).toHaveText(/8,192 pixels/);
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
  const file = Buffer.alloc(24 * 1024 * 1024 + 1);
  await page.locator('input[type=file]').setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: file });
  await expect(page.getByRole('alert')).toHaveText(/exceeds the size limit/);
});
