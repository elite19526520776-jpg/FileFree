import { expect, test } from '@playwright/test';
import { output } from './fixtures';

test('recognizes mixed Chinese and English offline, edits PDF text and removes model data', async ({ page, context }) => {
  test.setTimeout(100_000);
  const requests: string[] = [];
  const unexpected: string[] = [];
  context.on('request', request => {
    const url = new URL(request.url());
    if (!url.protocol.startsWith('http')) return;
    if (url.pathname.includes('/ocr-assets/')) requests.push(url.pathname);
    if (url.hostname !== '127.0.0.1' || request.method() !== 'GET') unexpected.push(url.origin);
  });

  await page.goto('tools/scan/');
  await expect(page.getByText('Ready to use offline')).toBeVisible();
  const importScan = () => page.locator('input[type=file]').first().setInputFiles('tests/e2e/samples/chinese.png');
  await importScan();
  const document = page.getByRole('region', { name: 'Document text' });
  await document.getByLabel('Recognition language').selectOption('mixed');
  const consent = document.getByRole('button', { name: /Download & recognize/ });
  await expect(consent).toContainText('9.2 MB');
  expect(requests).toHaveLength(0);
  await consent.click();
  const text = document.getByLabel('Page 1 · Recognized text');
  await expect(text).toHaveValue(/中文文档测试/, { timeout: 35_000 });
  const original = await text.inputValue();
  expect(original).toContain('資料保護');
  expect(original).toContain('Local test 1234');
  expect(new Set(requests).size).toBe(4);

  const searchable = page.getByLabel('Searchable PDF', { exact: true });
  await expect(searchable).toBeEnabled();
  await text.fill(original + '\nExtra line');
  await expect(searchable).toBeDisabled();
  const review = document.getByRole('button', { name: /Review lines/ });
  await expect(review).toHaveCount(0);
  await text.fill(original);
  await review.click();
  const proof = page.getByRole('dialog', { name: 'Review lines' });
  await expect(proof.getByText(/OCR confidence \d+\/100/)).toBeVisible();
  await expect(proof.getByRole('region', { name: 'Magnified line' })).toBeVisible();
  const field = proof.getByLabel('Corrected line');
  await field.fill('discard me');
  await proof.getByRole('button', { name: 'Cancel' }).last().click();
  await expect(text).toHaveValue(original);
  await review.click();
  const parts = original.split('\n');
  const line = parts.findIndex(part => part.includes('1234'));
  for (let index = 0; index < line; index++) await proof.getByRole('button', { name: 'Next line' }).click();
  await expect(field).toHaveValue(parts[line]!);
  await field.fill(parts[line]!.replace('1234', '7890'));
  await proof.getByRole('button', { name: 'Apply corrections' }).click();
  await expect(text).toHaveValue(original.replace('1234', '7890'));
  await searchable.check();
  const submit = page.getByRole('button', { name: 'Export scans', exact: true });
  await submit.click();
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  async function extracted() {
    const pdf = getDocument({ data: new Uint8Array(await output(page)), verbosity: 0 });
    try {
      const sheet = await (await pdf.promise).getPage(1);
      const { items } = await sheet.getTextContent();
      return items.flatMap(item => 'str' in item ? [item.str] : []).join('');
    } finally { await pdf.destroy(); }
  }
  expect(await extracted()).toContain('Local test 7890');
  await page.getByRole('button', { name: 'Quick workflows' }).first().click();
  const workflow = page.getByRole('dialog', { name: 'Quick workflows' });
  await workflow.getByRole('button', { name: 'Searchable contract' }).click();
  await workflow.getByRole('button', { name: 'Run workflow' }).click();
  await expect(page.getByRole('heading', { name: 'Workflow result' })).toBeVisible();
  expect(await extracted()).toContain('Local test 7890');
  await page.getByRole('button', { name: 'Save a copy' }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Document name').fill('Corrected');
  await modal.getByRole('button', { name: 'Save on this device' }).click();
  await expect(modal.getByText('Saved on this device.')).toBeVisible();
  const stored = await page.evaluate(() => new Promise<string>((resolve, reject) => {
    const db = indexedDB.open('filefree-scans:' + location.pathname.split('tools/')[0]);
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const request = db.result.transaction('pages').objectStore('pages').getAll();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(JSON.stringify(request.result[0][0].transcript));
      db.result.close();
    };
  }));
  expect(stored).toContain('Local test 7890');
  expect(stored).not.toContain('Local test 1234');
  await modal.getByRole('button', { name: 'Close library' }).click();
  await context.setOffline(true);
  await page.reload();
  await importScan();
  await document.getByLabel('Recognition language').selectOption('mixed');
  await document.getByRole('button', { name: 'Recognize remaining pages (1)' }).click();
  await expect(text).toHaveValue(original, { timeout: 35_000 });
  await searchable.check();
  await submit.click();
  expect(await extracted()).toContain('中文文档测试');
  await document.getByText('OCR resources', { exact: true }).click();
  await document.getByRole('button', { name: 'Remove cached OCR files' }).click();
  await expect(document.getByText('Cached OCR files removed.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear files' }).click();
  await importScan();
  await document.getByLabel('Recognition language').selectOption('mixed');
  await expect(consent).toContainText('9.2 MB');
  expect(unexpected).toEqual([]);
});

test.describe('interrupted network', () => {
  // Let the test route own the request, including in WebKit.
  test.use({ serviceWorkers: 'block' });
  test('cancels a pending resource download and leaves scans editable', async ({ page }) => {
    await page.route('**/ocr-assets/**', route => route.abort('aborted'));
    await page.goto('tools/scan/');
    await page.getByRole('button', { name: 'Try a sample' }).click();
    const document = page.getByRole('region', { name: 'Document text' });
    const consent = document.getByRole('button', { name: /Download & recognize/ });
    await consent.click();
    await expect(document.getByText(/Could not load OCR resources/)).toBeVisible();
    await page.unroute('**/ocr-assets/**');
    let release: () => void = () => {};
    const blocked = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/ocr-assets/**', async route => { await blocked; await route.abort(); });
    await page.getByRole('button', { name: 'Edit page 1' }).click();
    const editor = page.getByRole('dialog');
    const started = page.waitForRequest('**/ocr-assets/**');
    await editor.getByRole('button', { name: /Download & recognize/ }).click();
    await started;
    await expect(editor.locator('.scan-corner').first()).toBeDisabled();
    await expect(editor.getByRole('combobox', { name: 'Filter', exact: true })).toBeDisabled();
    await editor.locator('.scan-native-text').getByRole('button', { name: 'Cancel' }).click();
    await expect(editor.getByText('Task cancelled.')).toBeVisible();
    release();
    await expect(editor.locator('.scan-corner').first()).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Edit page 1' })).toBeEnabled();
    await expect(document.getByRole('textbox')).toHaveCount(0);
  });
});
