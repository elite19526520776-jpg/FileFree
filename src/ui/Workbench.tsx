import { lazy, Suspense, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  ArrowLeft, FileUp, LockKeyhole, UploadCloud,
} from 'lucide-react';
import { errorCode, fail } from '../core/errors';
import type { ImageOptions, Region } from '../core/image-plan';
import type { PageEdit } from '../core/pages';
import { parsePages } from '../core/pages';
import { limits, validateBatch } from '../core/validation';
import type { ImageFormat } from '../core/validation';
import type { Language, Translate } from '../i18n';
import { description, isImageTool } from '../tools';
import type { Tool } from '../tools';
import type { Output } from '../work/protocol';
import { download, FileList, Results, useObjectUrl } from './files';
import Redaction from './Redaction';
import { useJob } from './useJob';

const PdfPages = lazy(() => import('./PdfPages'));
const mimeOptions = ['image/jpeg', 'image/png', 'image/webp'] as const;
const mimeLabels = ['jpeg', 'png', 'webp'] as const;
const accepts = { image: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp', pdf: '.pdf,application/pdf', any: undefined };

export default function Workbench({ tool, t, language, compact = false }: {
  tool: Tool; t: Translate; language: Language; compact?: boolean;
}) {
  const single = 'single' in tool;
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [results, setResults] = useState<Output[]>([]);
  const [archive, setArchive] = useState<Output>();
  const [preview, setPreview] = useState<Blob>();
  const [pages, setPages] = useState<PageEdit[]>([]);
  const [range, setRange] = useState('');
  const [split, setSplit] = useState(false);
  const [pdfFormat, setPdfFormat] = useState<'image/jpeg' | 'image/png'>('image/png');
  const [pdfEdge, setPdfEdge] = useState(1440);
  const [format, setFormat] = useState<ImageFormat | ''>(tool.id === 'convert' ? 'image/jpeg' : '');
  const [quality, setQuality] = useState('85');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [target, setTarget] = useState(compact ? '100' : '');
  const [regions, setRegions] = useState<Region[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const runner = useJob();
  const url = useObjectUrl(preview);
  const busy = !!runner.busy;

  function select(next: File[]) {
    if (busy) return;
    runner.reset();
    try {
      if (next.length) validateBatch(next);
      if (single && next.length > 1) fail('count');
      for (const file of next) {
        if (!file.size) fail('empty');
        if ((tool.media === 'image' && file.size > limits.imageBytes) ||
          (tool.media === 'pdf' && file.size > limits.pdfBytes)) fail('size');
      }
    } catch (error) {
      runner.setError(errorCode(error));
      return;
    }
    setFiles(next);
    setResults([]);
    setArchive(undefined);
    setPreview(undefined);
    setRegions([]);
    setPages([]);
    setRange('');
    const file = next[0];
    if (!file) return;
    if (tool.id === 'organize' || tool.id === 'split' || tool.id === 'pdfImage') {
      void runner.start({ kind: 'inspect', file }, 'preparing', count => {
        setPages(Array.from({ length: count }, (_, index) => ({ index, turn: 0 })));
        setRange(count > 1 ? '1-' + count : '1');
      });
    } else if (tool.id === 'redact') {
      void runner.start({ kind: 'preview', file }, 'preparing', value => setPreview(value.blob));
    }
  }

  const imageSettings = isImageTool(tool);
  const requirePages = tool.id === 'split' || tool.id === 'organize' || tool.id === 'pdfImage';
  const missing = !files.length || (tool.id === 'merge' && files.length < 2) ||
    (requirePages && !pages.length) || (tool.id === 'redact' && (!url || !regions.length));

  function process() {
    const file = files[0];
    if (missing || !file || busy) return;
    if (compact && (!Number.isFinite(Number(target)) || Number(target) < 0.001)) {
      runner.setError('settings');
      return;
    }
    setResults([]);
    setArchive(undefined);
    const receive = (outputs: Output[]) => { setResults(outputs); };
    if (imageSettings) {
      const options: ImageOptions = {
        format: format || undefined,
        quality: tool.id === 'metadata' || tool.id === 'redact' ? 0.95 : Number(quality) / 100,
        width: width === '' ? undefined : Number(width),
        height: height === '' ? undefined : Number(height),
        targetBytes: target === '' ? undefined : Math.round(Number(target) * 1000),
        regions: tool.id === 'redact' ? regions : undefined,
      };
      if (tool.id === 'resize' && !options.width && !options.height) { runner.setError('settings'); return; }
      void runner.start({ kind: 'image', files, options }, 'working', receive);
    } else if (tool.id === 'organize') {
      void runner.start({ kind: 'organize', file, pages }, 'working', receive);
    } else if (tool.id === 'split' || tool.id === 'pdfImage') {
      const normalized = range.replace(/[–—]/g, '-');
      try { parsePages(normalized, pages.length); }
      catch (error) { runner.setError(errorCode(error)); return; }
      if (tool.id === 'pdfImage') {
        void runner.start({ kind: 'pdfImage', file, range: normalized, format: pdfFormat, edge: pdfEdge }, 'working', receive);
      } else {
        void runner.start({ kind: split ? 'split' : 'extract', file, range: normalized }, 'working', receive);
      }
    } else if (tool.id === 'zip') {
      void runner.start({ kind: 'zip', files: files.map(blob => ({ name: blob.name, blob })), enforceInputLimits: true }, 'working', receive);
    } else if (tool.id === 'merge' || tool.id === 'photoPdf') {
      void runner.start({ kind: tool.id, files }, 'working', receive);
    }
  }

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const next = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (next.length) select(next);
  }

  const generalImage = imageSettings && tool.id !== 'metadata' && tool.id !== 'redact';
  return <article className={compact ? 'workbench quick-compress' : 'workbench'}>
    {compact ? <h2>{t('quickCompress')}</h2> : <>
    <a href={import.meta.env.BASE_URL + '#tools'} className="back"><ArrowLeft size={17} />{t('back')}</a>
    <div className="work-heading">
      <div className={'tool-icon ' + tool.category}><tool.icon aria-hidden="true" size={26} /></div>
      <div><h1>{t(tool.id)}</h1><p>{t(description(tool))}</p></div>
    </div>
    </>}
    <div className="work-grid">
      <div className="panel work-files">
        <div className={'drop-zone' + (dragging ? ' dragging' : '')}
          onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
          onDrop={event => {
            event.preventDefault();
            setDragging(false);
            const dropped = Array.from(event.dataTransfer.files);
            if (dropped.length) select(dropped);
          }}>
          <div className="drop-icon"><UploadCloud size={24} aria-hidden="true" /></div>
          <input ref={input} type="file" className="file-input" tabIndex={-1} aria-hidden="true"
            disabled={busy} accept={accepts[tool.media]} multiple={!single} onChange={onPick} />
          <button type="button" className="button primary" disabled={busy} onClick={() => input.current?.click()}>
            <FileUp size={17} />{t(single ? 'chooseOne' : 'choose')}</button>
          <span>{t('drop')}</span>
          <small>{t(tool.media === 'image' ? 'formatsImage' : tool.media === 'pdf' ? 'formatsPdf' : 'formatsAny')}</small>
          {!single && tool.media !== 'any' && <small>{t('maxBatch')}</small>}
        </div>
        {!busy && files.length > 0 && <FileList items={files} change={select} t={t} language={language} />}
        {tool.id === 'redact' && url && <Redaction url={url} regions={regions} change={setRegions} disabled={busy} t={t} />}
      </div>
      <div className="panel work-settings">
        {generalImage && <fieldset disabled={busy}>
          {!compact && <>
          <legend>{t('settingImage')}</legend>
          <label>{t('format')}<select value={format} onChange={event => setFormat(event.target.value as ImageFormat | '')}>
            <option value="">{t('keep')}</option>
            {mimeOptions.map((mime, index) => <option key={mime} value={mime}>{t(mimeLabels[index]!)}</option>)}
          </select></label>
          <label>{t('quality')} <output>{quality}%</output>
            <input type="range" disabled={format === 'image/png' || busy} min={1} max={100} value={quality} onChange={event => setQuality(event.target.value)} />
          </label>
          <p className="hint">{t('pngQuality')}</p>
          <div className="fields">
            <label>{t('width')}<input type="number" min={1} max={8192} placeholder={t('auto')} value={width} onChange={event => setWidth(event.target.value)} /></label>
            <label>{t('height')}<input type="number" min={1} max={8192} placeholder={t('auto')} value={height} onChange={event => setHeight(event.target.value)} /></label>
          </div>
          <p className="hint">{t('dimensionsHelp')}</p>
          </>}
          <label>{t('target')}<input type="number" min={0.001} step="any" placeholder={t('auto')} value={target}
            onChange={event => setTarget(event.target.value)} /></label>
          <div className="presets">
            {[50, 100, 200, 500].map(value => <button type="button" key={value} aria-pressed={Number(target) === value}
              onClick={() => setTarget(String(value))}>{value} KB</button>)}
          </div>
          <p className="hint">{t(compact ? 'quickTargetHelp' : 'targetHelp')}</p>
        </fieldset>}
        {(tool.id === 'split' || tool.id === 'pdfImage') && <fieldset disabled={busy || !pages.length}>
          <legend>{t('pageRange')}</legend>
          <label>{t('pageRange')}<input value={range} maxLength={2500} placeholder="1, 3-5" onChange={event => setRange(event.target.value)} /></label>
          <p className="hint">{t('rangeHelp')}</p>
          {tool.id === 'split' ? <label className="checkbox"><input type="checkbox" checked={split}
            onChange={event => setSplit(event.target.checked)} />{t('splitEach')}</label> : <>
            <label>{t('format')}<select value={pdfFormat} onChange={event =>
              setPdfFormat(event.target.value as 'image/png' | 'image/jpeg')}>
              <option value="image/png">{t('png')}</option><option value="image/jpeg">{t('jpeg')}</option>
            </select></label>
            <label>{t('pdfImageResolution')}<select value={pdfEdge} onChange={event => setPdfEdge(Number(event.target.value))}>
              {[720, 1440, 2400].map(edge => <option key={edge} value={edge}>{edge} px</option>)}
            </select></label>
            <p className="hint">{t('pdfImageHelp')}</p>
          </>}
        </fieldset>}
        {tool.id === 'organize' && <fieldset disabled={busy}>
          <legend>{t('pageSettings')}</legend>
          {files[0] && pages.length ? <Suspense fallback={<p className="hint" role="status">{t('preparing')}</p>}>
            <PdfPages file={files[0]} pages={pages} change={setPages} disabled={busy} t={t} />
          </Suspense> : <p className="hint">{t('needPages')}</p>}
        </fieldset>}
        {tool.id === 'redact' && !regions.length && <p className="hint">{t('needRegion')}</p>}
        <div className="job-controls">
          <button className="button primary" disabled={busy || missing} onClick={process}>{t(compact ? 'compress' : 'run')}</button>
          {busy && <button className="button secondary" onClick={runner.stop}>{t('cancel')}</button>}
          <div className="job-status" role="status">
            {runner.busy && <>
              <span>{t(runner.busy)} {runner.status ? runner.status.done + '/' + runner.status.total : ''}</span>
              <progress aria-label={t(runner.busy)} max={runner.status?.total} value={runner.status?.done} />
            </>}
            {runner.cancelled && t('cancelled')}
          </div>
          {runner.error && <p className="warning" role="alert">{t(runner.error === 'pdf' ? 'pdfError' : runner.error)}</p>}
        </div>
        {!compact && <p className="local-hint"><LockKeyhole size={15} aria-hidden="true" />{t('local')}</p>}
      </div>
    </div>
    {results.length > 0 && <Results outputs={results} t={t} language={language} disabled={busy} archive={archive} zip={() => {
      void runner.start({ kind: 'zip', files: results }, 'working', outputs => {
        const zipped = outputs[0];
        if (zipped) {
          setArchive(zipped);
          download(zipped.name, zipped.blob);
        }
      });
    }} />}
  </article>;
}
