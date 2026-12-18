import { describe, expect, it } from 'vitest';
import { fullQuad } from '../../src/core/scan/geometry';
import { checkSavedPages } from '../../src/core/scan/library';
import type { SavedPage } from '../../src/core/scan/library';

function savedPage(): SavedPage {
  return {
    original: new Blob(['sample']),
    edits: { filter: 'scanOriginal', quad: fullQuad, contrast: 0, brightness: -50, turn: 90 },
    transcript: { text: '更正', lines: [{ text: '文字', x: 0.01, y: 0.05, width: 0.4, height: 0.12 }] },
  };
}

describe('saved scan validation', () => {
  it('counts original bytes while retaining independent edits and recognized coordinates', () => {
    const pages = [savedPage(), savedPage()];
    expect(checkSavedPages(pages)).toBe(12);
    expect(pages[0]?.transcript?.lines?.[0]?.text).toBe('文字');
    expect(pages[0]?.transcript?.text).toBe('更正');
  });

  it('rejects invalid saved images, crops, dimensions and out-of-range OCR before import', () => {
    const page = savedPage();
    expect(() => checkSavedPages(Array.from({ length: 17 }, savedPage))).toThrow();
    expect(() => checkSavedPages([{ ...page, original: new Blob() }])).toThrow();
    expect(() => checkSavedPages([{ ...page, edits: { ...page.edits, contrast: Infinity } }])).toThrow();
    page.transcript!.lines![0]!.confidence = 110;
    expect(() => checkSavedPages([page])).toThrow();
    page.transcript!.lines![0]!.confidence = 72;
    expect(checkSavedPages([page])).toBe(6);
    expect(() => checkSavedPages([{ ...page, edits: { ...page.edits,
      quad: [fullQuad[0], fullQuad[1], fullQuad[0], fullQuad[2]] } }])).toThrow();
    page.transcript!.lines![0]!.height = 2;
    expect(() => checkSavedPages([page])).toThrow();
  });
});
