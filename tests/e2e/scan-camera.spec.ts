import { expect, test } from '@playwright/test';

test('captures continuously, changes camera and torch, and releases every track on exit', async ({ page }) => {
  await page.addInitScript(() => {
    const tracks: MediaStreamTrack[] = [];
    const modes: string[] = [];
    const torches: boolean[] = [];
    Reflect.set(window, 'scanCameraFixture', { tracks, modes, torches });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: async (request: { video: { facingMode: { ideal: string } } }) => {
        modes.push(request.video.facingMode.ideal);
        const canvas = document.createElement('canvas');
        canvas.width = 360;
        canvas.height = 260;
        const ctx = canvas.getContext('2d')!;
        function paint() {
          ctx.fillStyle = '#182736';
          ctx.fillRect(0, 0, 360, 260);
          ctx.beginPath();
          ctx.moveTo(58, 35); ctx.lineTo(284, 46); ctx.lineTo(314, 228); ctx.lineTo(44, 204);
          ctx.closePath();
          ctx.fillStyle = '#f6f3e9';
          ctx.fill();
          ctx.fillStyle = '#344b41';
          ctx.fillRect(96, 98, 140, 9);
        }
        paint();
        const stream = canvas.captureStream(15);
        const timer = setInterval(paint, 66);
        const track = stream.getVideoTracks()[0]!;
        const stop = track.stop.bind(track);
        track.stop = () => { clearInterval(timer); stop(); };
        track.getCapabilities = () => ({ torch: true } as MediaTrackCapabilities);
        track.applyConstraints = async constraints => {
          const torch = (constraints?.advanced?.[0] as { torch: boolean } | undefined)?.torch;
          if (torch !== undefined) torches.push(torch);
        };
        tracks.push(track);
        return stream;
      },
    } });
  });
  await page.goto('./tools/scan/');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.getByText('Document edges detected')).toBeVisible();
  await page.getByRole('button', { name: 'Turn flashlight on' }).click();
  await expect(page.getByRole('button', { name: 'Turn flashlight off' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Capture page', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Capture page', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Scanned pages (2)' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch camera' }).click();
  await expect(page.getByRole('button', { name: 'Capture page', exact: true })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => {
    const { modes, torches, tracks } = Reflect.get(window, 'scanCameraFixture') as {
      modes: string[]; torches: boolean[]; tracks: MediaStreamTrack[];
    };
    return { modes, torches, first: tracks[0]?.readyState };
  })).toEqual({ modes: ['environment', 'user'], torches: [true], first: 'ended' });
  await page.getByRole('link', { name: 'FileFree', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your files stay yours.' })).toBeVisible();
  // Navigation discards the fixture, so test live tracks through same-document route change below too.
});

test('stops active tracks on a same-document exit', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas');
    Object.defineProperty(navigator, 'mediaDevices', { value: {
      getUserMedia: async () => {
        const stream = canvas.captureStream(8);
        const track = stream.getVideoTracks()[0]!;
        const context = canvas.getContext('2d')!;
        const tick = setInterval(() => context.fillRect(0, 0, 300, 150), 100);
        const stop = track.stop.bind(track);
        track.stop = () => { clearInterval(tick); stop(); };
        Reflect.set(window, 'scanTestTrack', track);
        return stream;
      },
    } });
  });
  await page.goto('./#tool/scan');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.getByRole('button', { name: 'Stop camera' })).toBeVisible();
  await page.evaluate(() => { location.hash = 'tools'; });
  await expect(page.getByRole('heading', { name: 'Your files stay yours.' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (Reflect.get(window, 'scanTestTrack') as MediaStreamTrack).readyState)).toBe('ended');
});
