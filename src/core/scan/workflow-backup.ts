import { fail } from '../errors';
import { cleanPresets, presetLimit } from './workflow';
import type { Preset } from './workflow';

export const workflowBundleFormat = 'filefree-workflow-presets';
export const workflowBundleVersion = 1;
export const workflowBundleLimit = 128 * 1024;

type WorkflowPresetBundle = {
  format: typeof workflowBundleFormat;
  version: typeof workflowBundleVersion;
  presets: Preset[];
};

function parseBundle(text: string): WorkflowPresetBundle {
  if (text.length > workflowBundleLimit) fail('settings');
  let value: unknown;
  try { value = JSON.parse(text); } catch { fail('settings'); }
  if (!value || typeof value !== 'object') fail('settings');
  const bundle = value as Partial<WorkflowPresetBundle>;
  if (bundle.format !== workflowBundleFormat || bundle.version !== workflowBundleVersion || !Array.isArray(bundle.presets)) {
    fail('settings');
  }
  return { format: workflowBundleFormat, version: workflowBundleVersion, presets: cleanPresets(bundle.presets) };
}

/** Serialize only validated, non-sensitive workflow settings. No files, text, pages or watermarks are included. */
export function exportPresetBundle(presets: readonly Preset[]): Blob {
  const clean = cleanPresets([...presets]);
  const bundle: WorkflowPresetBundle = { format: workflowBundleFormat, version: workflowBundleVersion, presets: clean };
  return new Blob([JSON.stringify(bundle, null, 2) + '\n'], { type: 'application/json' });
}

/** Merge an imported bundle without overwriting local presets or accepting duplicate names. */
export function importPresetBundle(text: string, current: readonly Preset[] = []): Preset[] {
  const existing = cleanPresets([...current]);
  const incoming = parseBundle(text).presets;
  if (existing.length + incoming.length > presetLimit) fail('settings');
  const names = new Set(existing.map(item => item.name.toLowerCase()));
  if (incoming.some(item => names.has(item.name.toLowerCase()))) fail('settings');
  return cleanPresets([...existing, ...incoming]);
}
