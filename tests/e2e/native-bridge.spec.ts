import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { unzipSync } from 'fflate';
import { photo } from './fixtures';

test.use({ serviceWorkers: 'block' });

test('mock iOS bridge imports, OCRs and saves scans without contacting a server', async ({ page }) => {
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
  await page.addInitScript(({ stagedPath, length }) => {
    const files = new Map<string, string>();
    const state: { discarded?: string; languages?: string[]; text?: string; pdf?: string; zip?: string } = {};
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
          FileFreeVision: ['scan', 'discard', 'recognize', 'copyText'],
          FileFreeFiles: ['save'],
        }).map(([name, methods]) => ({ name, methods: methods.map(name => ({ name, rtype: 'promise' })) })),
        async nativePromise(plugin: string, method: string, args: { path: string; uri: string; id: string; data: string; languages: string[]; text: string; type: string }) {
          switch (plugin + '.' + method) {
            case 'Filesystem.readdir': return { files: [] };
            case 'Filesystem.writeFile': files.set(args.path, atob(args.data)); break;
            case 'Filesystem.appendFile': files.set(args.path, (files.get(args.path) ?? '') + atob(args.data)); break;
            case 'Filesystem.getUri': return { uri: 'file:///' + args.path };
            case 'Filesystem.rmdir':
              for (const key of files.keys()) if (key.startsWith(args.path + '/')) files.delete(key);
              break;
            case 'FileFreeVision.scan': return { id: 'synthetic-scan', pages: [1, 2].map(index => ({ path: 'file:///cache/test-' + index + '.jpg', bytes: length })) };
            case 'FileFreeVision.discard': state.discarded = args.id; break;
            case 'FileFreeVision.recognize':
              if (!files.get(args.uri.slice(8))?.startsWith('\xff\xd8')) throw new Error('Expected a staged JPEG');
              state.languages = args.languages;
              return { lines: [{ text: '合成簡體和繁體 ABC', x: .2, y: .2, width: .7, height: .05 }] };
            case 'FileFreeVision.copyText': state.text = args.text; break;
            case 'FileFreeFiles.save': {
              const payload = btoa(files.get(args.uri.slice(8)) ?? '');
              if (args.type === 'application/pdf') state.pdf = payload;
              if (args.type === 'application/zip') state.zip = payload;
              break;
            }
            default: throw new Error('Unexpected bridge call');
          }
        },
      },
    });
  }, { stagedPath, length: jpg.length });

  await page.goto('tools/scan/');
  await page.getByRole('button', { name: 'Scan with iOS camera' }).click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit page 1', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByRole('button', { name: 'Recognize text on device' }).click();
  const text = editor.getByLabel('Recognized text');
  await expect(text).toHaveValue('合成簡體和繁體 ABC');
  await text.fill('测试測試 ABC');
  await editor.getByRole('button', { name: 'Copy text' }).click();
  await expect(editor.getByText('Text copied.')).toBeVisible();
  await editor.getByRole('button', { name: 'Save edits' }).click();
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
