import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Maximize, Undo2, X } from 'lucide-react';
import { filters } from '../../core/scan/enhance';
import type { Filter } from '../../core/scan/enhance';
import { clamp, fullQuad, validQuad } from '../../core/scan/geometry';
import type { Point, Quad } from '../../core/scan/geometry';
import type { ScanEdits } from '../../core/scan/scan';
import type { Translate } from '../../i18n';
import { runJob } from '../../work/run';
import { useObjectUrl } from '../files';
import { Outline } from './Outline';
import type { StudioPage, Transcript } from './types';

const NativeText = lazy(() => import('./NativeText'));
const corners = ['scanCorner1', 'scanCorner2', 'scanCorner3', 'scanCorner4'] as const;

function replaceCorner(edits: ScanEdits, index: number, point: Point): ScanEdits {
  const quad = edits.quad.map((value, i) => i === index ? {
    x: clamp(point.x), y: clamp(point.y),
  } : value) as unknown as Quad;
  return validQuad(quad) ? { ...edits, quad } : edits;
}

export default function ScanEditor({ page, t, close, save }: {
  page: StudioPage; t: Translate; close: () => void; save: (edits: ScanEdits, transcript?: Transcript) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; snapshot: ScanEdits }>(null);
  const [edits, setEdits] = useState(page.edits);
  const [transcript, setTranscript] = useState(page.transcript);
  const [recognizing, setRecognizing] = useState(false);
  const [history, setHistory] = useState<ScanEdits[]>(page.previous ? [page.previous] : []);
  const [zoom, setZoom] = useState<Point & { width: number; height: number }>();
  const [view, setView] = useState<'corners' | 'after' | 'compare'>('corners');
  const [full, setFull] = useState(false);
  const [render, setRender] = useState<{ edits: ScanEdits; blob?: Blob }>();
  const before = useObjectUrl(page.preview);
  const current = render?.edits === edits ? render : undefined;
  const after = useObjectUrl(current?.blob);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useEffect(() => {
    if (view === 'corners') return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void runJob({ kind: 'scanPreview', page: { original: page.original, edits } }, controller.signal).then(blob => {
        if (!controller.signal.aborted) setRender({ edits, blob });
      }).catch(() => {
        if (!controller.signal.aborted) setRender({ edits });
      });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [view, edits, page.original]);

  function remember(snapshot: ScanEdits) {
    setHistory(items => [...items.slice(-23), snapshot]);
  }
  function change(next: ScanEdits) {
    if (next === edits) return;
    remember(edits);
    setEdits(next);
  }

  function update(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (recognizing || drag.current?.id !== event.pointerId || !picture.current) return;
    const rect = picture.current.getBoundingClientRect();
    const point = { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
    setZoom({ ...point, width: rect.width, height: rect.height });
    setEdits(currentEdits => replaceCorner(currentEdits, index, point));
  }

  function endDrag() {
    const entry = drag.current;
    if (entry && entry.snapshot !== edits) remember(entry.snapshot);
    drag.current = null;
    setZoom(undefined);
  }

  function nudge(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.shiftKey ? 0.025 : 0.006;
    const direction = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const point = edits.quad[index]!;
    change(replaceCorner(edits, index, { x: point.x + direction[0]!, y: point.y + direction[1]! }));
  }

  return <dialog ref={dialog} className={'scan-editor' + (full ? ' scan-editor-full' : '')} aria-labelledby="scan-editor-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <header className="scan-editor-header">
      <h2 id="scan-editor-title">{t('scanEdit')}</h2>
      <div>
        <button type="button" className="icon-button" aria-label={t(full ? 'scanExitFull' : 'scanFull')} onClick={() => setFull(!full)}>
          <Maximize size={19} />
        </button>
        <button type="button" className="icon-button" aria-label={t('cancel')} onClick={close}><X size={21} /></button>
      </div>
    </header>
    <div className="scan-editor-body">
      <div>
        <div className="filters scan-view" role="group" aria-label={t('scanEdit')}>
          <button type="button" aria-pressed={view === 'corners'} onClick={() => setView('corners')}>{t('scanCornerView')}</button>
          <button type="button" aria-pressed={view === 'after'} onClick={() => setView('after')}>{t('after')}</button>
          <button type="button" aria-pressed={view === 'compare'} onClick={() => setView('compare')}>{t('scanCompare')}</button>
        </div>
        {view === 'corners' && <>
          <p className="hint">{t(page.quad ? 'scanEdgesFound' : 'scanNoEdges')}</p>
          {before && <div className="scan-stage">
            <div className="scan-picture" ref={picture}>
              <img src={before} alt={t('before')} draggable={false} />
              <Outline quad={edits.quad} />
              {edits.quad.map((point, index) => <button key={index} type="button" disabled={recognizing} className="scan-corner"
                style={{ left: point.x * 100 + '%', top: point.y * 100 + '%' }} aria-label={t(corners[index]!)}
                onPointerDown={event => {
                  if (!event.isPrimary || event.button !== 0) return;
                  drag.current = { id: event.pointerId, snapshot: edits };
                  event.currentTarget.setPointerCapture(event.pointerId);
                  const rect = picture.current!.getBoundingClientRect();
                  setZoom({ ...point, width: rect.width, height: rect.height });
                }} onPointerMove={event => update(event, index)}
                onPointerUp={endDrag} onLostPointerCapture={endDrag} onKeyDown={event => nudge(event, index)} />)}
              {zoom && <span className="scan-magnifier" aria-hidden="true" style={{
                backgroundImage: 'url(' + before + ')',
                backgroundSize: (zoom.width * 3) + 'px ' + (zoom.height * 3) + 'px',
                backgroundPosition: (43 - zoom.x * zoom.width * 3) + 'px ' + (43 - zoom.y * zoom.height * 3) + 'px',
              }} />}
            </div>
          </div>}
          <button type="button" disabled={recognizing} className="text-button" onClick={() => change({ ...edits, quad: page.quad ?? fullQuad })}>
            {t('scanResetCorners')}
          </button>
        </>}
        {view !== 'corners' && <div className={'scan-preview' + (view === 'compare' ? ' scan-preview-pair' : '')}>
          {view === 'compare' && before && <figure><img src={before} alt={t('before')} /><figcaption>{t('before')}</figcaption></figure>}
          {after ? <figure><img src={after} alt={t('after')} /><figcaption>{t('after')}</figcaption></figure> :
            <p className="hint" role="status">{t(current ? 'previewUnavailable' : 'preparing')}</p>}
        </div>}
      </div>
      <fieldset className="panel scan-edit-settings">
        <legend>{t('scanFilter')}</legend>
        <label>{t('scanFilter')}<select disabled={recognizing} value={edits.filter} onChange={event => {
          change({ ...edits, filter: event.target.value as Filter });
          if (view === 'corners') setView('after');
        }}>{filters.map(filter => <option key={filter} value={filter}>{t(filter)}</option>)}</select></label>
        {(['brightness', 'contrast'] as const).map(field => <label key={field}>
          {t(field === 'brightness' ? 'scanBrightness' : 'scanContrast')} <output>{edits[field]}</output>
          <input type="range" disabled={recognizing} min={-50} max={50} value={edits[field]} onChange={event => {
            change({ ...edits, [field]: Number(event.target.value) });
            if (view === 'corners') setView('after');
          }} />
        </label>)}
        <button type="button" className="button secondary" disabled={recognizing || !history.length} onClick={() => {
          const latest = history.at(-1);
          if (latest) { setEdits(latest); setHistory(history.slice(0, -1)); }
        }}><Undo2 size={16} />{t('scanUndo')}</button>
        <Suspense fallback={null}>
          <NativeText pages={[{ ...page, edits, transcript }]} t={t} onBusy={setRecognizing}
            update={(_, result) => setTranscript(result)} />
        </Suspense>
      </fieldset>
    </div>
    <footer className="scan-editor-footer">
      <button type="button" className="button primary" disabled={recognizing}
        onClick={() => save(edits, transcript)}>{t('scanSaveEdit')}</button>
    </footer>
  </dialog>;
}
