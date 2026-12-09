import { expect, test } from '@playwright/test';
import { output, photo } from './fixtures';

test('compresses from the homepage with presets and a custom target', async ({ page }) => {
  await page.goto('.');
  await expect(page.getByRole('heading', { name: 'Compress to a target size' })).toBeVisible();
  await page.getByRole('button', { name: '50 KB', exact: true }).click();
  await expect(page.getByLabel('Target size (KB)')).toHaveValue('50');
  await page.locator('input[type=file]').setInputFiles({
    name: 'photo.png', mimeType: 'image/png', buffer: await photo(page, 540, 350),
  });
  await page.getByRole('button', { name: 'Compress images', exact: true }).click();
  await expect(page.getByText('Target reached.')).toBeVisible();
  expect((await output(page)).length).toBeLessThanOrEqual(50_000);
  await page.getByLabel('Target size (KB)').fill('37');
  await page.getByRole('button', { name: 'Compress images', exact: true }).click();
  expect((await output(page)).length).toBeLessThanOrEqual(37_000);
  expect(new URL(page.url()).hash).toBe('');
});
