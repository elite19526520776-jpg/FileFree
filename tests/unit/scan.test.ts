import { describe, expect, it } from 'vitest';
import { detectDocument } from '../../src/core/scan/detect';
import { enhance } from '../../src/core/scan/enhance';
import { cross, fullQuad, homography, rectify, validQuad } from '../../src/core/scan/geometry';
import type { Quad, Raster } from '../../src/core/scan/geometry';
import { checkScanBatch, scanLimits } from '../../src/core/scan/scan';

function raster(width: number, height: number, color: (x: number, y: number) => number[]): Raster {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    data.set([...color(x, y), 255], 4 * (y * width + x));
  }
  return { width, height, data };
}

function pixel(source: Raster, x: number, y: number) {
  return Array.from(source.data.slice((source.width * y + x) * 4, (source.width * y + x) * 4 + 4));
}

const skewed: Quad = [{ x: .21, y: .12 }, { x: .85, y: .21 }, { x: .90, y: .89 }, { x: .11, y: .80 }];

describe('document geometry', () => {
  it('detects slanted document edges instead of a bounding rectangle', () => {
    const image = raster(260, 200, (x, y) => {
      const point = { x: x / 259, y: y / 199 };
      const inside = skewed.every((p, i) => cross(p, skewed[(i + 1) % 4]!, point) >= 0);
      const shade = inside ? (x < 102 ? 166 : 239) : 45;
      return [shade, shade, shade];
    });
    const edges = detectDocument(image);
    expect(edges).not.toBeNull();
    edges!.forEach((point, i) => {
      expect(Math.abs(point.x - skewed[i]!.x)).toBeLessThan(.043);
      expect(Math.abs(point.y - skewed[i]!.y)).toBeLessThan(.043);
    });
    expect(detectDocument(raster(150, 100, () => [120, 120, 120]))).toBeNull();
  });

  it('maps a trapezoid using a projective interior point and bilinear pixel sampling', () => {
    const quad: Quad = [{ x: .25, y: 0 }, { x: .75, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    const project = homography(quad);
    expect(project(.5, .5).x).toBeCloseTo(.5);
    expect(project(.5, .5).y).toBeCloseTo(1 / 3);
    const source = raster(101, 101, (x, y) => [x, y, 90]);
    const output = rectify(source, quad, 0, 101);
    expect(pixel(output, 0, 0)).toEqual([25, 0, 90, 255]);
    expect(pixel(output, output.width - 1, output.height - 1)).toEqual([100, 100, 90, 255]);
    expect(pixel(output, 50, 50)[1]).toBe(33);
  });

  it('rotates raster dimensions and rejects crossed corners', () => {
    const source = raster(100, 60, (x, y) => [x, y, 0]);
    const rotated = rectify(source, fullQuad, 90, 100);
    expect([rotated.width, rotated.height]).toEqual([60, 100]);
    expect(pixel(rotated, 0, 0)).toEqual([0, 59, 0, 255]);
    const crossed: Quad = [fullQuad[0], fullQuad[2], fullQuad[1], fullQuad[3]];
    expect(validQuad(crossed)).toBe(false);
    expect(() => rectify(source, crossed, 0, 100)).toThrow('scanCorners');
  });
});

describe('scan enhancement and limits', () => {
  it('reduces a paper shadow without removing dark strokes or red ink', () => {
    const source = raster(240, 120, (x, y) => {
      if (x > 30 && x < 70 && y > 44 && y < 56) return [35, 35, 35];
      if (x > 143 && x < 182 && y > 44 && y < 56) return [180, 45, 55];
      const bg = x < 120 ? 144 : 232;
      return [bg, bg, bg];
    });
    enhance(source, 'scanShadow', 0, 0);
    expect(Math.abs(pixel(source, 25, 28)[0]! - pixel(source, 225, 28)[0]!)).toBeLessThan(12);
    expect(pixel(source, 51, 52)[0]!).toBeLessThan(170);
    const [r, g] = pixel(source, 161, 52);
    expect(r! - g!).toBeGreaterThan(100);
  });

  it('distinguishes grayscale and black and white from the untouched source', () => {
    const image = raster(60, 40, x => x < 20 ? [180, 50, 30] : [225, 225, 225]);
    const original = image.data.slice();
    enhance(image, 'scanOriginal', 0, 0);
    expect(image.data).toEqual(original);
    enhance(image, 'scanGray', 10, 0);
    const [r, g, b] = pixel(image, 8, 10);
    expect(r).toBe(g);
    expect(g).toBe(b);
    enhance(image, 'scanBW', 0, 0);
    expect([0, 255]).toContain(pixel(image, 8, 10)[0]);
  });

  it('enforces scan page, batch byte and single file limits', () => {
    expect(() => checkScanBatch([])).toThrow('empty');
    expect(() => checkScanBatch(Array.from({ length: scanLimits.pages + 1 }, () => new Blob(['x'])))).toThrow('scanBatchLimit');
    expect(() => checkScanBatch([{ size: scanLimits.input + 1 } as Blob])).toThrow('scanBatchLimit');
    expect(() => checkScanBatch([{ size: 25 * 1024 * 1024 } as Blob])).toThrow('size');
  });
});
