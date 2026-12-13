import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { output, photo } from './fixtures';

async function startScan(page: Page) {
  await page.goto('tools/scan/');
  const image = await photo(page, 300, 180);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: image });
  await expect(page.getByRole('button', { name: 'Save a copy' })).toBeEnabled();
}

async function saveCopy(page: Page, name: string, folder: string) {
  await page.getByRole('button', { name: 'Save a copy' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Document name').fill(name);
  await dialog.getByLabel('Folder', { exact: true }).fill(folder);
  await dialog.getByRole('button', { name: 'Save on this device' }).click();
  await expect(dialog.getByText('Saved on this device.')).toBeVisible();
  await expect(dialog.getByText(name, { exact: true })).toBeVisible();
}

test('saves only on request, restores edits after reload and exports a saved scan', async ({ page }) => {
  await startScan(page);
  const library = page.getByRole('button', { name: 'Saved scans', exact: true });
  const modal = page.getByRole('dialog');
  const close = modal.getByRole('button', { name: 'Close library' });
  await library.click();
  await expect(modal.getByText(/No saved scans/)).toBeVisible();
  await close.click();
  await page.getByRole('button', { name: 'Rotate page 1' }).click();
  await saveCopy(page, 'Lesson 文档', 'Inbox');
  expect(await modal.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await modal.getByRole('button', { name: 'Rename or move Lesson 文档' }).click();
  await modal.getByLabel('Document name').fill('Lesson 02');
  await modal.getByLabel('Folder', { exact: true }).fill('School');
  await modal.getByRole('button', { name: 'Save changes' }).click();
  await expect(modal.getByText('Document updated.')).toBeVisible();
  await close.click();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Scanned pages (0)' })).toBeVisible();
  await library.click();
  await modal.getByLabel('Search names and folders').fill('inbox');
  await expect(modal.getByText('No scans match these filters.')).toBeVisible();
  await modal.getByLabel('Search names and folders').fill('LESSON');
  await modal.getByLabel('Filter by folder').selectOption({ label: 'School' });
  await modal.getByRole('button', { name: 'Open Lesson 02' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.scan-page-list')).toContainText('90°');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  const pdf = await PDFDocument.load(await output(page));
  const { width, height } = pdf.getPage(0).getSize();
  expect(height).toBeGreaterThan(width);

  await page.getByRole('button', { name: 'Rotate page 1' }).click();
  await library.click();
  await modal.getByRole('button', { name: 'Open Lesson 02' }).click();
  await modal.getByRole('button', { name: 'Cancel' }).click();
  await close.click();
  await expect(page.locator('.scan-page-list')).toContainText('180°');
  await library.click();
  await modal.getByRole('button', { name: 'Open Lesson 02' }).click();
  await modal.getByRole('button', { name: 'Replace current pages' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.scan-page-list')).toContainText('90°');
});

test('duplicate names cannot overwrite scans, deletion clears only saved copies', async ({ page }) => {
  await startScan(page);
  await saveCopy(page, 'Copy', 'Folder A');
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: 'Save a copy' }).click();
  await modal.getByLabel('Document name').fill('Copy');
  await modal.getByLabel('Folder', { exact: true }).fill('Folder A');
  const save = modal.getByRole('button', { name: 'Save on this device' });
  await save.click();
  await expect(modal.getByRole('alert')).toContainText('already contains');
  await modal.getByLabel('Folder', { exact: true }).fill('Folder B');
  await save.click();
  await expect(modal.getByRole('listitem')).toHaveCount(2);
  await modal.getByLabel('Filter by folder').selectOption({ label: 'Folder B' });
  await modal.getByRole('button', { name: 'Delete Copy' }).click();
  await modal.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(modal.getByRole('listitem')).toHaveCount(1);
  await expect(modal.getByRole('listitem')).toContainText('Folder A');
  const clear = modal.getByRole('button', { name: 'Delete all saved scans' });
  await clear.click();
  await modal.getByRole('button', { name: 'Cancel' }).click();
  await expect(modal.getByRole('listitem')).toHaveCount(1);
  await clear.click();
  await clear.click();
  await expect(modal.getByText('All saved scans deleted.')).toBeVisible();
  await modal.getByRole('button', { name: 'Close library' }).click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (1)' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Saved scans', exact: true }).click();
  await expect(modal.getByText(/No saved scans/)).toBeVisible();
});

test('disabled device storage keeps the scan usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Disabled', 'SecurityError'); } });
  });
  await startScan(page);
  await page.getByRole('button', { name: 'Saved scans', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('Could not access');
  await dialog.getByRole('button', { name: 'Close library' }).click();
  await expect(page.getByRole('button', { name: 'Export scans', exact: true })).toBeEnabled();
});
