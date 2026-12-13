import { fail } from '../errors';
import { decodeImageSource, encodeCanvas } from '../image';
import { checkImageOptions } from '../image-plan';
import { createImagePdf } from '../pdf';
import { readImage } from '../validation';

// Composite first so a PDF reader cannot remove the watermark as a separate object.
export async function cardSheet(sides: Blob[], watermark: string, quality: number,
  targetBytes: number | undefined, signal: AbortSignal) {
  checkImageOptions({ quality, targetBytes });
  if (sides.length !== 2 || watermark.length > 64) fail('settings');
  const sheet = document.createElement('canvas');
  sheet.width = 1697;
  sheet.height = 2400;
  try {
    const ctx = sheet.getContext('2d', { alpha: false });
    if (!ctx) fail('unsupported');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    for (const [i, file] of sides.entries()) {
      signal.throwIfAborted();
      const { blob } = await readImage(file);
      const source = await decodeImageSource(blob, true, signal);
      try {
        // Fit the card inside an 85.6 × 54 mm box, accounting for PDF margins.
        const scale = Math.min(728 / source.width, 459 / source.height);
        const width = source.width * scale, height = source.height * scale;
        ctx.save();
        ctx.translate(sheet.width / 2, i === 0 ? 800 : 1600);
        ctx.drawImage(source.source, -width / 2, -height / 2, width, height);
        if (watermark.trim()) {
          ctx.beginPath();
          ctx.rect(-width / 2, -height / 2, width, height);
          ctx.clip();
          ctx.rotate(-Math.atan2(height, width) * .65);
          ctx.fillStyle = 'rgba(123, 30, 36, .48)';
          ctx.font = '600 ' + Math.min(42, height * .14) + 'px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(watermark.trim(), 0, 0, width * .88);
        }
        ctx.restore();
      } finally { source.release(); }
    }
    // Each card occupies only part of the A4 raster. Preserve its pixels and limit
    // automatic JPEG degradation even when the requested budget is impossible.
    const encode = async (strength: number) => {
      signal.throwIfAborted();
      const jpeg = await encodeCanvas(sheet, 'image/jpeg', strength).catch(() => fail('encode'));
      const pdf = await createImagePdf('a4', false, signal);
      await pdf.add(jpeg);
      return pdf.save();
    };
    let blob = await encode(quality);
    if (targetBytes !== undefined && blob.size > targetBytes && quality > .65) {
      let low = .65, high = quality;
      const minimum = await encode(low);
      if (minimum.size < blob.size) blob = minimum;
      if (minimum.size <= targetBytes) {
        for (let attempt = 0; attempt < 5; attempt++) {
          const mid = (low + high) / 2;
          const candidate = await encode(mid);
          if (candidate.size <= targetBytes) { low = mid; blob = candidate; }
          else high = mid;
        }
      }
    }
    signal.throwIfAborted();
    return [{ name: 'filefree-card.pdf', blob, targetMet: targetBytes === undefined ? undefined : blob.size <= targetBytes }];
  } finally { sheet.width = sheet.height = 1; }
}
