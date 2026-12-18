import { describe, expect, it } from 'vitest';
import { cleanPresets, planWorkflow, templates, validWorkflow } from '../../src/core/scan/workflow';
import { fullQuad } from '../../src/core/scan/geometry';
import type { ScanSource } from '../../src/core/scan/scan';

const page: ScanSource = {
  original: new Blob(['sample']),
  edits: { filter: 'scanColor', turn: 90, quad: fullQuad, brightness: 12, contrast: -15 },
};
const edited = { ...page, lines: [{ text: 'corrected', x: 0, y: 0, width: 1, height: 1 }] };
const preset = { name: 'Contract', settings: templates.flowContract };

describe('workflow plans', () => {
  it('keeps ordered text corrections and requests OCR only for missing pages', () => {
    const plan = planWorkflow([edited, page], preset.settings);
    expect(plan.pending).toEqual([plan.pages[1]]);
    expect(plan.pages[0]?.lines).toEqual(edited.lines);
    expect(plan.options).toMatchObject({ searchable: true, paper: 'a4', quality: .9 });
    expect(planWorkflow([edited], { ...preset.settings, filter: 'scanGray' }).pending).toHaveLength(1);
  });

  it('applies filters to copies, keeps geometry and omits text on image-only exports', () => {
    const plan = planWorkflow([edited], templates.flowStudy);
    expect(plan.pages[0]?.edits).toEqual({ ...page.edits, filter: 'scanShadow' });
    expect(plan.pages[0]?.lines).toBeUndefined();
    expect(edited.edits.filter).toBe('scanColor');
    expect(planWorkflow([page], templates.flowPhoto).options.targetBytes).toBe(200000);
  });

  it('enforces page limits, side count and purpose for ID workflows', () => {
    expect(() => planWorkflow([], preset.settings)).toThrow('empty');
    expect(() => planWorkflow(Array(17).fill(page), preset.settings)).toThrow('scanBatchLimit');
    expect(() => planWorkflow([page], templates.flowCard, 'sample')).toThrow('settings');
    expect(() => planWorkflow([page, page], templates.flowCard, '  ')).toThrow('settings');
    expect(planWorkflow([page, page], templates.flowCard, 'sample').options.paper).toBe('a4');
  });

  it('removes all non-setting properties, including unexpected private fields', () => {
    const raw = { ...preset, original: 'private', settings: { ...preset.settings, text: 'private', watermark: 'private' } };
    expect(cleanPresets([raw])).toEqual([preset]);
    expect(() => cleanPresets([preset, { ...preset, name: ' CONTRACT ' }])).toThrow('settings');
    expect(() => cleanPresets(Array(17).fill(preset))).toThrow('settings');
    expect(() => cleanPresets([null])).toThrow('settings');
  });

  it('rejects malformed or out-of-range persisted settings', () => {
    for (const patch of [{ quality: NaN }, { paper: 'page' }, { output: 'svg' }, { targetKB: 0 }, { targetKB: 64001 },
      { targetKB: 10.5 }, { language: 'unknown' }, { filter: 'bad' }, { quality: 101 }]) {
      expect(validWorkflow({ ...preset.settings, ...patch })).toBe(false);
    }
  });
});
