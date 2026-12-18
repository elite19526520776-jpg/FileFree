import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { unzipSync } from 'fflate';
import { photo } from './fixtures';

test.use({ serviceWorkers: 'block' });

async function openScanner(page: Page, interrupt = false) {
  const foreignRequests: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '127.0.0.1') foreignRequests.push(url.origin);
  });
  await page.goto('.');
  const jpg = await photo(page, 280, 210, 'image/jpeg');
  expect(jpg.readUInt16BE(0)).toBe(0xffd8);
  const stagedPath = '/filefree/native-scan.jpg';
  await page.route('**' + stagedPath, route => route.fulfill({ body: jpg, contentType: 'image/jpeg' }));
  await page.addInitScript(({ stagedPath, length, interrupt }) => {
    const files = new Map<string, string>();
    const state: {
      discarded?: string; languages?: string[]; text?: string; pdf?: string; zip?: string;
      calls: number; cancelled: number; txt?: string; staged: number;
    } = { calls: 0, cancelled: 0, staged: 0 };
    let waiting: { id: string; reject: () => void } | undefined;
    Object.assign(window, {
      mockNative: state,
      // Native WebViews can reject workers for bundled assets on a custom scheme.
      Worker: class { constructor() { throw new DOMException('Worker unavailable', 'SecurityError'); } },
      CapacitorCustomPlatform: { name: 'ios' },
      Capacitor: {
        getPlatform: () => 'ios',
        convertFileSrc: () => stagedPath,
        PluginHeaders: Object.entries({
          Filesystem: ['writeFile', 'appendFile', 'getUri', 'rmdir', 'readdir'],
          FileFreeVision: ['scan', 'discard', 'recognize', 'cancelRecognition', 'copyText'],
          FileFreeFiles: ['save'],
        }).map(([name, methods]) => ({ name, methods: methods.map(name => ({ name, rtype: 'promise' })) })),
        async nativePromise(plugin: string, method: string, args: { path: string; uri: string; id: string; data: string; languages: string[]; text: string; type: string }) {
          switch (plugin + '.' + method) {
            case 'Filesystem.readdir': return { files: [] };
            case 'Filesystem.writeFile': files.set(args.path, atob(args.data)); state.staged = files.size; break;
            case 'Filesystem.appendFile': files.set(args.path, (files.get(args.path) ?? '') + atob(args.data)); break;
            case 'Filesystem.getUri': return { uri: 'file:///' + args.path };
            case 'Filesystem.rmdir':
              for (const key of files.keys()) if (key.startsWith(args.path + '/')) files.delete(key);
              state.staged = files.size;
              break;
            case 'FileFreeVision.scan': return { id: 'synthetic-scan', pages: [1, 2].map(index => ({ path: 'file:///cache/test-' + index + '.jpg', bytes: length })) };
            case 'FileFreeVision.discard': state.discarded = args.id; break;
            case 'FileFreeVision.recognize':
              if (!files.get(args.uri.slice(8))?.startsWith('\xff\xd8')) throw new Error('Expected a staged JPEG');
              state.languages = args.languages;
              state.calls++;
              if (interrupt && state.calls === 2) {
                return new Promise((_, reject) => { waiting = { id: args.id, reject }; });
              }
              if (interrupt && state.calls === 3) throw new Error('Simulated Vision failure');
              if (interrupt && state.calls === 4) return { lines: [{ text: '第二頁' }] };
              return { lines: [{ text: '合成簡體和繁體 ABC', x: .2, y: .2, width: .7, height: .05, confidence: 70 }] };
            case 'FileFreeVision.cancelRecognition':
              if (waiting?.id === args.id) { state.cancelled++; waiting.reject(); waiting = undefined; }
              break;
            case 'FileFreeVision.copyText': state.text = args.text; break;
            case 'FileFreeFiles.save': {
              const payload = btoa(files.get(args.uri.slice(8)) ?? '');
              if (args.type === 'application/pdf') state.pdf = payload;
              if (args.type === 'application/zip') state.zip = payload;
              if (args.type === 'text/plain') state.txt = payload;
              break;
            }
            default: throw new Error('Unexpected bridge call');
          }
        },
      },
    });
  }, { stagedPath, length: jpg.length, interrupt });

  await page.goto('tools/scan/');
  await page.getByRole('button', { name: 'Scan with iOS camera' }).click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible();
  return foreignRequests;
}

test('mock iOS bridge imports, OCRs and saves scans without contacting a server', async ({ page }) => {
  const foreignRequests = await openScanner(page);
  await page.getByRole('button', { name: 'Edit page 1', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByRole('button', { name: 'Recognize text on device' }).click();
  const text = editor.getByLabel('Recognized text');
  await expect(text).toHaveValue('合成簡體和繁體 ABC');
  await editor.getByRole('button', { name: 'Review lines' }).click();
  const review = page.getByRole('dialog', { name: 'Review lines' });
  await expect(review.getByRole('button', { name: 'Next score below 80 (1)' })).toBeVisible();
  await review.getByLabel('Corrected line').fill('测试測試 ABC');
  await review.getByRole('button', { name: 'Apply corrections' }).click();
  await editor.getByRole('button', { name: 'Copy text' }).click();
  await expect(editor.getByText('Text copied.')).toBeVisible();
  await editor.getByRole('button', { name: 'Save edits' }).click();
  await expect(page.getByLabel('Page 1 · Recognized text')).toHaveValue('测试測試 ABC');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const readState = () => page.evaluate(() => (window as Window & {
    mockNative?: { discarded?: string; languages?: string[]; text?: string; pdf?: string; zip?: string };
  }).mockNative);
  await expect.poll(async () => (await readState())?.pdf?.length ?? 0).toBeGreaterThan(100);
  const state = await readState();
  expect(state?.discarded).toBe('synthetic-scan');
  expect(state?.languages).toEqual(['zh-Hans', 'zh-Hant', 'en-US']);
  expect(state?.text).toBe('测试測試 ABC');
  expect((await PDFDocument.load(Buffer.from(state!.pdf!, 'base64'))).getPageCount()).toBe(2);
  await page.getByLabel('Output format').selectOption('image/png');
  await page.getByRole('button', { name: 'Export scans', exact: true }).click();
  await page.getByRole('button', { name: 'Download all as ZIP', exact: true }).click();
  await expect.poll(async () => (await readState())?.zip?.length ?? 0).toBeGreaterThan(100);
  const zip = unzipSync(Buffer.from((await readState())!.zip!, 'base64'));
  expect(Object.keys(zip)).toHaveLength(2);
  for (const image of Object.values(zip)) expect(image.slice(0, 4)).toEqual(new Uint8Array([137, 80, 78, 71]));
  expect(foreignRequests).toEqual([]);
});

test('batch OCR keeps edits across cancellation, retries and reordered TXT export', async ({ page }) => {
  const foreignRequests = await openScanner(page, true);
  const state = () => page.evaluate(() => (window as Window & {
    mockNative?: { calls: number; cancelled: number; staged: number; txt?: string; languages?: string[] };
  }).mockNative);
  const document = page.getByRole('region', { name: 'Document text' });
  const recognize = document.getByRole('button', { name: /Recognize remaining pages/ });
  await document.getByLabel('Recognition language').selectOption('zh-Hant');
  await recognize.click();
  await expect.poll(async () => (await state())?.calls).toBe(2);
  await expect(page.getByRole('button', { name: 'Rotate page 1' })).toBeDisabled();
  await document.getByRole('button', { name: 'Cancel' }).click();
  await expect(document.getByText('Task cancelled.')).toBeVisible();
  expect(await state()).toMatchObject({ cancelled: 1, staged: 0, languages: ['zh-Hant'] });
  const first = document.getByLabel('Page 1 · Recognized text');
  await first.fill('');
  await first.fill('修訂 ABC');
  await expect(recognize).toContainText('(1)');
  await recognize.click();
  await expect(document.getByRole('alert')).toContainText('Page 2');
  await expect(first).toHaveValue('修訂 ABC');
  await recognize.click();
  await expect(document.getByLabel('Page 2 · Recognized text')).toHaveValue('第二頁');
  await page.getByRole('button', { name: 'Move up Page 2' }).click();
  await expect(first).toHaveValue('第二頁');
  await document.getByRole('button', { name: 'TXT' }).click();
  await expect.poll(async () => (await state())?.txt).toBeTruthy();
  expect(Buffer.from((await state())!.txt!, 'base64').toString()).toBe('第二頁\n\f\n修訂 ABC');
  await expect.poll(async () => (await state())?.staged).toBe(0);
  await page.getByRole('button', { name: 'Rotate page 1' }).click();
  await expect(first).toHaveCount(0);
  await expect(document.getByLabel('Page 2 · Recognized text')).toHaveValue('修訂 ABC');
  await page.getByRole('button', { name: 'Clear files' }).click();
  await expect(document).toHaveCount(0);
  expect(foreignRequests).toEqual([]);
});
