import { lazy, Suspense, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { ArrowLeft, Camera, Images, ScanLine, Share2, SwitchCamera, Zap } from 'lucide-react';
import { errorCode } from '../../core/errors';
import { parsePages } from '../../core/pages';
import { filters } from '../../core/scan/enhance';
import type { Filter } from '../../core/scan/enhance';
import { fullQuad } from '../../core/scan/geometry';
import { checkScanBatch } from '../../core/scan/scan';
import type { ScanOptions } from '../../core/scan/scan';
import type { Language, Translate } from '../../i18n';
import { nativePlatform } from '../../native/platform';
import type { Output } from '../../work/protocol';
import { download, Results } from '../files';
import { useJob } from '../useJob';
import { Outline } from './Outline';
import PageList from './PageList';
import ScanEditor from './ScanEditor';
import type { StudioPage } from './types';
import { useCamera } from './useCamera';
import './scan.css';

const accepted = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
const NativeText = lazy(() => import('./NativeText'));

function ScanStatus({ runner, t }: { runner: ReturnType<typeof useJob>; t: Translate }) {
  return <>
    <div className="job-status" role="status">
      {runner.busy && <>
        <span>{t(runner.busy)} {runner.status ? runner.status.done + '/' + runner.status.total : ''}</span>
        <progress aria-label={t(runner.busy)} max={runner.status?.total} value={runner.status?.done} />
      </>}
      {runner.cancelled && t('cancelled')}
    </div>
    {runner.busy && <button className="button secondary" onClick={runner.stop}>{t('cancel')}</button>}
    {runner.error && <p className="warning" role="alert">{t(runner.error === 'pdf' ? 'pdfError' : runner.error)}</p>}
  </>;
}

export default function ScanStudio({ t, language }: { t: Translate; language: Language }) {
  const [phase, setPhase] = useState<'capture' | 'export'>('capture');
  const [pages, setPages] = useState<StudioPage[]>([]);
  const [editing, setEditing] = useState<StudioPage>();
  const [retake, setRetake] = useState<number>();
  const [taking, setTaking] = useState(false);
  const [batchFilter, setBatchFilter] = useState<Filter>('scanAuto');
  const [format, setFormat] = useState<ScanOptions['format']>('pdf');
  const [paper, setPaper] = useState<ScanOptions['paper']>('a4');
  const [quality, setQuality] = useState(88);
  const [target, setTarget] = useState('');
  const [range, setRange] = useState('');
  const [recognizing, setRecognizing] = useState(false);
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [archive, setArchive] = useState<Output>();
  const imageInput = useRef<HTMLInputElement>(null);
  const systemCamera = useRef<HTMLInputElement>(null);
  const sequence = useRef(0);
  const runner = useJob();
  const camera = useCamera();
  const platform = nativePlatform();
  const busy = !!runner.busy || taking || recognizing;
  let selection = pages;
  if (range.trim()) {
    try {
      selection = parsePages(range.replace(/[–—]/g, '-'), pages.length).map(index => pages[index]!);
    } catch { selection = []; }
  }

  function clearOutput() { setOutputs([]); setArchive(undefined); }

  function change(next: StudioPage[]) {
    if (next.length !== pages.length || next.some((page, index) => page.id !== pages[index]?.id)) setRange('');
    setPages(next.map(page => page.transcript && page.transcript.edits !== page.edits
      ? { ...page, transcript: undefined } : page));
    if (retake !== undefined && !next.some(page => page.id === retake)) setRetake(undefined);
    clearOutput();
    runner.reset();
  }

  function importFiles(files: File[]) {
    if (!files.length || runner.busy) return;
    setPhase('capture');
    runner.reset();
    const incoming = retake === undefined ? files : files.slice(0, 1);
    try {
      checkScanBatch([...pages.filter(page => page.id !== retake).map(page => page.original), ...incoming]);
    } catch (error) { runner.setError(errorCode(error)); return; }
    void runner.start({ kind: 'scanImport', files: incoming }, 'preparing', samples => {
      const added = samples.map<StudioPage>((sample, index) => ({
        ...sample, id: retake ?? ++sequence.current, original: incoming[index]!,
        edits: { quad: sample.quad ?? fullQuad, turn: 0, filter: 'scanAuto', brightness: 0, contrast: 0 },
      }));
      change(retake === undefined ? [...pages, ...added] : pages.map(page => page.id === retake ? added[0]! : page));
      setRetake(undefined);
    });
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    importFiles(files);
  }

  async function takePage() {
    if (busy) return;
    setPhase('capture');
    setTaking(true);
    try {
      const file = await camera.capture();
      if (file) importFiles([file]);
      else runner.setError('decode');
    } catch { runner.setError('encode'); }
    finally { setTaking(false); }
  }

  async function nativeCapture() {
    if (busy) return;
    camera.stop();
    setTaking(true);
    setPhase('capture');
    runner.reset();
    try {
      const { scanNative } = await import('../../native/mobile');
      importFiles(await scanNative());
    } catch { runner.setError('scanNativeError'); }
    finally { setTaking(false); }
  }

  function exportPages() {
    if (!selection.length || busy) return;
    setPhase('export');
    clearOutput();
    void runner.start({
      kind: 'scanExport', pages: selection.map(({ original, edits }) => ({ original, edits })),
      options: { format, paper, quality: quality / 100, targetBytes: target ? Math.round(Number(target) * 1000) : undefined },
    }, 'working', setOutputs);
  }

  function zip() {
    if (archive) { download(archive.name, archive.blob); return; }
    setPhase('export');
    void runner.start({ kind: 'zip', files: outputs }, 'working', items => {
      const asset = items[0];
      if (!asset) return;
      const named = { ...asset, name: 'filefree-scan.zip' };
      setArchive(named);
      download(named.name, named.blob);
    });
  }

  async function share() {
    const items = archive ? [archive] : outputs;
    const files = items.map(item => new File([item.blob], item.name, { type: item.blob.type }));
    const fallback = () => {
      if (items.length === 1) download(items[0]!.name, items[0]!.blob);
      else zip();
    };
    try {
      if (platform) {
        const { shareNative } = await import('../../native/mobile');
        await shareNative(items);
      } else if (navigator.share && navigator.canShare?.({ files })) await navigator.share({ files });
      else fallback();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) fallback();
    }
  }

  return <article className="scan-studio workbench">
    <a href={import.meta.env.BASE_URL + '#tools'} className="back"><ArrowLeft size={17} />{t('back')}</a>
    <div className="work-heading">
      <div className="tool-icon"><ScanLine size={26} aria-hidden="true" /></div>
      <div><h1>{t('scan')}</h1><p>{t('scanDesc')}</p></div>
    </div>
    <div className="scan-layout">
      <section aria-label={t('scanCamera')} className="panel scan-capture"
        onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
        onDrop={event => {
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          if (!busy) importFiles(Array.from(event.dataTransfer.files));
        }}>
        <input ref={imageInput} type="file" className="file-input" tabIndex={-1} aria-hidden="true"
          disabled={busy} accept={accepted} multiple={retake === undefined} onChange={pick} />
        <input ref={systemCamera} type="file" className="file-input" tabIndex={-1} aria-hidden="true"
          disabled={busy} accept="image/*" capture="environment" onChange={pick} />
        {retake !== undefined && <div className="scan-retake-note" role="status">{t('scanSelected')}
          <button className="text-button" disabled={busy} onClick={() => setRetake(undefined)}>{t('scanCancelRetake')}</button>
        </div>}
        {camera.stream && <>
          <div className="scan-feed">
            <video ref={camera.video} aria-label={t('scanLive')} playsInline muted autoPlay
              onLoadedData={() => camera.setReady(true)} />
            {camera.edges && <Outline quad={camera.edges} />}
          </div>
          <p className="hint">{t(camera.edges ? 'scanEdgeFound' : 'scanEdgeLook')}</p>
        </>}
        <div className="scan-capture-controls">
          {platform === 'ios' && !camera.stream && <button className="button primary" disabled={busy}
            onClick={() => void nativeCapture()}><Camera size={19} />{t('scanNative')}</button>}
          {camera.stream ? <>
            <button className="button primary scan-shutter" onClick={() => void takePage()} disabled={busy || !camera.ready}>
              <Camera size={22} />{t(retake === undefined ? 'scanTake' : 'scanTakeAgain')}
            </button>
            <button className="button secondary" disabled={busy}
              onClick={() => void camera.start(camera.facing === 'user' ? 'environment' : 'user')}>
              <SwitchCamera size={18} />{t('scanSwitchCamera')}
            </button>
            {camera.supportsTorch && <button className="button secondary" aria-pressed={camera.torch}
              onClick={() => void camera.toggleTorch()}><Zap size={17} />{t(camera.torch ? 'scanTorchOff' : 'scanTorchOn')}</button>}
            <button className="button secondary" onClick={camera.stop}>{t('scanStopCamera')}</button>
          </> : <button className={'button ' + (platform === 'ios' ? 'secondary' : 'primary')} onClick={() => void camera.start()} disabled={busy || camera.waiting}>
            <Camera size={19} />{t('scanCamera')}
          </button>}
          <button className="button secondary" onClick={() => imageInput.current?.click()} disabled={busy}>
            <Images size={18} />{t('scanImport')}
          </button>
          <button className="text-button" onClick={() => { camera.stop(); systemCamera.current?.click(); }} disabled={busy}>
            {t('scanSystem')}
          </button>
          {camera.waiting && <button className="text-button" onClick={camera.stop}>{t('cancel')}</button>}
        </div>
        {camera.waiting && <p className="hint" role="status">{t('scanCameraPending')}</p>}
        {camera.error && <p className="warning" role="alert">{t(camera.error)}</p>}
        {phase === 'capture' && <ScanStatus runner={runner} t={t} />}
        <p className="hint scan-privacy">{t(platform ? 'scanNativePrivacy' : 'scanPrivacy')}</p>
        <p className="hint">{t('scanLimits')}</p>
      </section>
      <section className="panel scan-pages" aria-labelledby="scan-pages-title">
        <div className="section-line"><h2 id="scan-pages-title">{t('scanPageList')} ({pages.length})</h2>
          {!!pages.length && <button className="text-button" disabled={busy} onClick={() => change([])}>{t('clear')}</button>}</div>
        {pages.length ? <>
          <PageList pages={pages} t={t} disabled={busy} change={change} edit={page => { camera.stop(); setEditing(page); }}
            retake={page => { setRetake(page.id); runner.reset(); }} />
          <div className="scan-batch">
            <label>{t('scanFilter')}<select value={batchFilter} disabled={busy}
              onChange={event => setBatchFilter(event.target.value as Filter)}>
              {filters.map(item => <option value={item} key={item}>{t(item)}</option>)}
            </select></label>
            <button className="button secondary" disabled={busy} onClick={() => change(pages.map(page => ({
              ...page, previous: page.edits, edits: { ...page.edits, filter: batchFilter },
            })))}>{t('scanApplyAll')}</button>
          </div>
        </> : <p className="hint">{t('scanEmpty')}</p>}
      </section>
    </div>
    {platform === 'ios' && pages.length > 0 && <Suspense fallback={null}>
      <section className="panel scan-export" aria-label={t('scanOcrTitle')}>
        <h2>{t('scanOcrTitle')}</h2>
        <NativeText pages={pages} t={t} batch disabled={!!runner.busy || taking || camera.waiting || !!editing}
          onBusy={value => { if (value) camera.stop(); setRecognizing(value); }}
          update={(id, transcript) => setPages(current => current.map(item =>
            item.id === id && item.edits === transcript.edits ? { ...item, transcript } : item))} />
      </section>
    </Suspense>}
    <section className="panel scan-export" aria-label={t('scanExport')}>
      <h2>{t('scanExport')}</h2>
      <fieldset disabled={busy || !pages.length} onChange={clearOutput}>
        {pages.length > 1 && <div className="scan-range">
          <label>{t('pageRange')}<input value={range} maxLength={100} placeholder={t('allPages')}
            aria-invalid={!selection.length} aria-describedby="scan-range-help"
            onChange={event => setRange(event.target.value)} /></label>
          <p id="scan-range-help" className={selection.length ? 'hint' : 'warning'} role="status">
            {selection.length ? t('scanRangeHelp') : t('scanRangeError')} ({selection.length}/{pages.length})
          </p>
        </div>}
        <div className="scan-export-fields">
          <label>{t('format')}<select value={format} onChange={event => setFormat(event.target.value as ScanOptions['format'])}>
            <option value="pdf">PDF</option><option value="image/jpeg">{t('jpeg')}</option>
            <option value="image/png">{t('png')}</option>
          </select></label>
          {format === 'pdf' && <label>{t('scanPaper')}<select value={paper} onChange={event => setPaper(event.target.value as ScanOptions['paper'])}>
            <option value="a4">A4</option><option value="a5">A5</option><option value="letter">Letter</option>
            <option value="original">{t('scanOriginalPaper')}</option>
          </select></label>}
          <label>{t(format === 'pdf' ? 'scanTargetPdf' : 'scanTargetImage')}<input type="number" inputMode="decimal" min={0.001}
            step="any" value={target} placeholder={t('auto')} onChange={event => setTarget(event.target.value)} /></label>
          {format !== 'image/png' && <label>{t('quality')} <output>{quality}%</output><input type="range"
            min={1} max={100} value={quality} onChange={event => setQuality(Number(event.target.value))} /></label>}
        </div>
        <p className="hint">{t('scanTargetHint')}</p>
        <button className="button primary" disabled={!selection.length} onClick={exportPages}>{t('scanExport')}</button>
      </fieldset>
      {phase === 'export' && <ScanStatus runner={runner} t={t} />}
    </section>
    {!!outputs.length && <>
      <Results outputs={outputs} disabled={busy} t={t} language={language} zip={zip} archive={archive}
        targetMiss={t('scanTargetMiss')} />
      <button type="button" className="button secondary scan-share" onClick={() => void share()} disabled={busy}>
        <Share2 size={17} />{t('scanShare')}
      </button>
    </>}
    {editing && <ScanEditor key={editing.id} page={editing} t={t} close={() => setEditing(undefined)} save={(edits, transcript) => {
      change(pages.map(item => item.id === editing.id ? { ...item, previous: item.edits, edits, transcript } : item));
      setEditing(undefined);
    }} />}
  </article>;
}
