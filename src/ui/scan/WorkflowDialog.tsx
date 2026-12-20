import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Download, FileDown, FileSearch, IdCard, Images, Play, Save, Trash2, Upload, X } from 'lucide-react';
import { filters } from '../../core/scan/enhance';
import { cleanPresets, presetLimit, templates, validWorkflow } from '../../core/scan/workflow';
import type { Preset, Workflow } from '../../core/scan/workflow';
import { exportPresetBundle, importPresetBundle } from '../../core/scan/workflow-backup';
import type { Key, Language, Translate } from '../../i18n';
import { printBytes } from '../../i18n';
import { nativePlatform } from '../../native/platform';
import type { Output } from '../../work/protocol';
import { useJob } from '../useJob';
import { positionedText } from './transcript';
import type { StudioPage } from './types';
import { refreshResources, useResources } from './useResources';
import { download } from '../files';

const storageKey = 'filefree-workflows:v1:' + import.meta.env.BASE_URL;
const icons = { flowStudy: BookOpen, flowContract: FileSearch, flowPhoto: Images, flowCard: IdCard };
const builtin = Object.keys(templates) as (keyof typeof templates)[];

function readPresets() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw && raw.length > 32_768) return;
    return cleanPresets(raw === null ? [] : JSON.parse(raw));
  } catch { return; }
}

type Props = {
  t: Translate; language: Language; pages: StudioPage[]; order: number[]; total: number;
  protectCard: boolean; watermark: string; close: () => void;
  complete: (outputs: Output[]) => void;
};

export default function WorkflowDialog({ t, language, pages, order, total, protectCard, watermark, close, complete }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const runner = useJob();
  const [presets, setPresets] = useState(readPresets);
  const [builtinKey, setBuiltinKey] = useState<keyof typeof templates>(protectCard ? 'flowCard' : 'flowStudy');
  const [savedName, setSavedName] = useState('');
  const [settings, setSettings] = useState<Workflow>(templates[builtinKey]);
  const [purpose, setPurpose] = useState(watermark);
  const [action, setAction] = useState<'save' | 'delete'>();
  const [name, setName] = useState('');
  const [notice, setNotice] = useState<Key>();
  const [error, setError] = useState<Key>();
  const { output, filter, paper, quality, targetKB } = settings;
  const card = output === 'card';
  const searchable = output === 'searchable';
  const pdf = output === 'pdf' || searchable;
  const source = pages.map(page => ({ original: page.original, edits: page.edits, lines: positionedText(page) }));
  const mismatch = searchable && filter === 'keep' && pages.some((page, i) => page.transcript && !source[i]?.lines);
  const count = searchable ? source.filter(page => filter !== 'keep' || !page.lines).length : 0;
  const platform = nativePlatform();
  const webModels = count > 0 && !mismatch && platform !== 'ios';
  const { status, failed } = useResources(settings.language, !webModels);
  const bytes = webModels ? status?.downloadBytes ?? 0 : 0;
  const valid = validWorkflow(settings);
  const canRun = !runner.busy && valid && pages.length && (!protectCard || card) &&
    (!card || (pages.length === 2 && purpose.trim())) && !mismatch && (!webModels || status);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function reset() {
    setError(undefined);
    setNotice(undefined);
    setAction(undefined);
    setName('');
    runner.reset();
  }

  function choose(key: keyof typeof templates, preset?: Preset) {
    reset();
    setSavedName(preset?.name ?? '');
    setBuiltinKey(key);
    setSettings(preset?.settings ?? templates[key]);
    setPurpose(watermark);
  }

  function update(patch: Partial<Workflow>) {
    setError(undefined);
    setNotice(undefined);
    runner.reset();
    setSettings({ ...settings, ...patch });
  }

  function persist(remove: boolean) {
    if (!presets || (!remove && (!valid || !name.trim()))) return;
    const title = name.trim();
    if (!remove && presets.length >= presetLimit) { setError('flowLimit'); return; }
    if (!remove && presets.some(item => item.name.toLowerCase() === title.toLowerCase())) {
      setError('flowDuplicate'); return;
    }
    try {
      if (JSON.stringify(readPresets()) !== JSON.stringify(presets)) { setError('flowStorage'); return; }
      const next = cleanPresets(remove ? presets.filter(item => item.name !== savedName) :
        [...presets, { name: title, settings }]);
      if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
      setPresets(next);
      if (remove) choose(protectCard ? 'flowCard' : 'flowStudy');
      else { reset(); setSavedName(title); }
      setNotice(remove ? 'flowDeleted' : 'flowSaved');
    } catch { setError('flowStorage'); }
  }

  function exportPresets() {
    if (!presets?.length) return;
    try { download('filefree-workflow-presets.json', exportPresetBundle(presets)); setNotice('flowExported'); setError(undefined); }
    catch { setError('flowBackupInvalid'); }
  }

  async function importPresets(file: File) {
    try {
      const next = importPresetBundle(await file.text(), presets ?? []);
      if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
      setPresets(next);
      setNotice('flowImported'); setError(undefined);
    } catch { setError('flowBackupInvalid'); setNotice(undefined); }
    finally { if (importInput.current) importInput.current.value = ''; }
  }

  async function run() {
    if (!canRun) return;
    reset();
    await runner.start({ kind: 'workflow', pages: source, settings, allowedBytes: bytes,
      watermark: card ? purpose : '' }, 'working', complete);
    if (webModels) refreshResources();
  }

  return <dialog ref={dialog} className="scan-library scan-flow" aria-labelledby="flow-title"
    onCancel={event => { event.preventDefault(); if (runner.busy) runner.stop(); else close(); }}>
    <header>
      <h2 id="flow-title">{t('flowTitle')}</h2>
      <button className="icon-button" type="button" disabled={!!runner.busy} aria-label={t('flowClose')}
        onClick={close}><X size={20} /></button>
    </header>
    <div className="library-body panel">
      <fieldset disabled={!!runner.busy}>
        <div className="flow-tiles" role="group" aria-label={t('flowBuiltin')}>
          {builtin.map(key => {
            const Icon = icons[key];
            return <button key={key} type="button" aria-pressed={!savedName && key === builtinKey}
              disabled={protectCard && key !== 'flowCard'} onClick={() => choose(key)}>
              <Icon size={20} />{t(key)}
            </button>;
          })}
        </div>
        {!!presets?.length && <div className="flow-custom">
          <label>{t('flowStored')}<select value={savedName} onChange={event =>
            choose(builtinKey, presets.find(item => item.name === event.target.value))}>
            <option value="">{t('flowBuiltin')}</option>
            {presets.map(item => <option key={item.name} disabled={protectCard && item.settings.output !== 'card'}
              value={item.name}>{item.name}</option>)}
          </select></label>
          {savedName && <button type="button" className="icon-button library-remove" aria-label={t('flowDelete')}
            onClick={() => { reset(); setAction('delete'); }}><Trash2 size={17} /></button>}
        </div>}
        <div className="flow-backup">
          <input ref={importInput} type="file" accept="application/json,.json" hidden onChange={event => {
            const file = event.target.files?.[0]; if (file) void importPresets(file);
          }} />
          <button type="button" className="text-button" disabled={!!runner.busy || !presets}
            onClick={() => importInput.current?.click()}><Upload size={16} />{t('flowImport')}</button>
          <button type="button" className="text-button" disabled={!!runner.busy || !presets?.length}
            onClick={exportPresets}><Download size={16} />{t('flowExport')}</button>
          <span className="hint"><FileDown size={14} />{t('flowBackupHint')}</span>
        </div>
        <div className="flow-settings">
          <label>{t('scanFilter')}<select value={filter} onChange={event => update({ filter: event.target.value as Workflow['filter'] })}>
            <option value="keep">{t('flowKeep')}</option>
            {filters.map(item => <option key={item} value={item}>{t(item)}</option>)}
          </select></label>
          <label>{t('format')}<select value={output} disabled={protectCard}
            onChange={event => update({ output: event.target.value as Workflow['output'] })}>
            <option value="pdf">PDF</option><option value="searchable">{t('scanSearchable')}</option>
            <option value="jpeg">{t('jpeg')}</option><option value="png">{t('png')}</option>
            <option value="card">{t('flowCard')}</option>
          </select></label>
          {pdf && <label>{t('scanPaper')}<select value={paper} onChange={event => update({ paper: event.target.value as Workflow['paper'] })}>
            <option value="a4">A4</option><option value="a5">A5</option><option value="letter">Letter</option>
            <option value="original">{t('scanOriginalPaper')}</option>
          </select></label>}
          {searchable && <label>{t('scanOcrLanguage')}<select value={settings.language}
            onChange={event => update({ language: event.target.value as Workflow['language'] })}>
            <option value="mixed">{t('scanOcrMixed')}</option><option value="en-US">{t('scanEnglish')}</option>
            <option value="zh-Hans">{t('scanOcrSimplified')}</option><option value="zh-Hant">{t('scanOcrTraditional')}</option>
          </select></label>}
          <label>{t(pdf || card ? 'scanTargetPdf' : 'scanTargetImage')}<input type="number" inputMode="numeric"
            min={1} max={64000} step={1} value={targetKB ?? ''} placeholder={t('auto')}
            onChange={event => update({ targetKB: event.target.value ? Number(event.target.value) : null })} /></label>
          {output !== 'png' && <label>{t('quality')} <output>{quality}%</output><input type="range" min={1}
            max={100} value={quality} onChange={event => update({ quality: Number(event.target.value) })} /></label>}
        </div>
        {card && <label>{t('flowCardMark')}<input type="text" autoComplete="off" maxLength={64} value={purpose}
          placeholder={t('scanCardExample')} onChange={event => { setPurpose(event.target.value); runner.reset(); }} /></label>}
        {protectCard && <p className="hint">{t('flowCardOnly')}</p>}
        {card && <p className="hint">{t('scanCardNeed')} {t('scanCardNote')}</p>}
        {searchable && <p className="hint">{t(filter === 'keep' ? 'flowExisting' : 'flowFresh')} {t('flowCount')} {count}
          {language === 'zh-CN' ? '。' : '. '}{!platform && t('scanFontHint')} {webModels && bytes > 0 && t('scanOcrResourceHint')}</p>}
        {targetKB !== null && <p className="hint">{t(card ? 'scanCardTargetHint' : 'scanTargetHint')}</p>}
        {!valid && <p className="warning" role="alert">{t('flowTarget')}</p>}
        {action === 'save' ? <form onSubmit={event => { event.preventDefault(); persist(false); }}>
          <label>{t('flowName')}<input autoComplete="off" maxLength={40} value={name}
            onChange={event => { setName(event.target.value); setError(undefined); }} /></label>
          <p className="hint">{t('flowPrivacy')}</p>
          <div className="library-buttons"><button type="button" className="text-button" onClick={reset}>{t('cancel')}</button>
            <button className="button secondary" disabled={!name.trim() || !valid}>{t('flowSave')}</button></div>
        </form> : action === 'delete' ? <div className="library-buttons">
          <span>{t('flowConfirm')} {savedName}</span>
          <button type="button" className="text-button" onClick={reset}>{t('cancel')}</button>
          <button type="button" className="button library-danger" onClick={() => persist(true)}>{t('flowDelete')}</button>
        </div> : <button type="button" className="text-button flow-save" disabled={!valid || !presets}
          onClick={() => { reset(); setAction('save'); }}><Save size={16} />{t('flowSave')}</button>}
        {!presets && <p className="hint">{t('flowStorage')}</p>}
        {notice && <p role="status" className="success">{t(notice)}</p>}
        {error && <p role="alert" className="warning">{t(error)}</p>}
      </fieldset>
      <div className="flow-plan">
        {order.length > 0 ? <><strong>{t('flowSelection')} {order.join(' → ')}</strong>
          <ArrowRight size={15} /><span>{t(filter === 'keep' ? 'flowKeep' : filter)}</span>
          <ArrowRight size={15} /><strong>{output === 'pdf' ? 'PDF' : t(output === 'searchable' ? 'scanSearchable' :
            card ? 'flowCard' : output === 'png' ? 'png' : 'jpeg')}</strong>
          <p className="hint">{t('flowInfo')}</p></> :
          <p>{t(total ? 'scanRangeError' : 'flowEmpty')}</p>}
      </div>
      {mismatch && <p role="alert" className="warning">{t('scanLineMismatch')}</p>}
      {webModels && !status && <p role="status">{t(failed ? 'scanOcrUnavailable' : 'flowPreparing')}</p>}
      {runner.error && <p role="alert" className="warning">{t(runner.error === 'pdf' ? 'pdfError' : runner.error)}</p>}
      {runner.cancelled && <p role="status">{t('cancelled')}</p>}
    </div>
    <div className="flow-actions">
      {runner.busy ? <>
        <span role="status">{t(runner.status && runner.status.done < count ? 'scanOcrBusy' : 'working')}</span>
        <progress aria-label={t('working')} value={runner.status?.done} max={runner.status?.total} />
        <button type="button" className="button secondary" onClick={runner.stop}>{t('cancel')}</button>
      </> : <button type="button" className="button primary" disabled={!canRun || !!action} onClick={() => void run()}>
        <Play size={16} />{bytes ? t('flowDownload') + ' · ' + printBytes(bytes, language) : t('flowRun')}
      </button>}
    </div>
  </dialog>;
}
