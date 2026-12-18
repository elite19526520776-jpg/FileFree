import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { OcrLine, ScanSource } from '../../core/scan/scan';
import type { Translate } from '../../i18n';
import { runJob } from '../../work/run';
import { useObjectUrl } from '../files';

export function canReview(text: string, lines?: OcrLine[]): lines is OcrLine[] {
  return !!lines?.length && lines.length <= 1024 && lines.length === text.split(/\r?\n/).length &&
    lines.every(line => [line.x, line.y, line.width, line.height].every(Number.isFinite) &&
      line.width > 0 && line.height > 0 && line.x >= 0 && line.y >= 0 &&
      line.x + line.width <= 1.00001 && line.y + line.height <= 1.00001);
}

function Magnifier({ image, line, t }: { image: HTMLImageElement; line: OcrLine; t: Translate }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const output = canvas.current!;
    const w = image.naturalWidth, h = image.naturalHeight;
    const x = Math.max(0, Math.floor(line.x * w) - 6);
    const y = Math.max(0, Math.floor(line.y * h) - 4);
    const width = Math.min(w - x, Math.ceil((line.x + line.width) * w) + 6 - x);
    const height = Math.min(h - y, Math.ceil((line.y + line.height) * h) + 4 - y);
    output.width = width;
    output.height = height;
    output.getContext('2d')?.drawImage(image, x, y, width, height, 0, 0, width, height);
    output.parentElement!.scrollLeft = 0;
    return () => { output.width = output.height = 1; };
  }, [image, line]);
  return <div className="proof-crop" tabIndex={0} role="region" aria-label={t('proofZoom')}>
    <canvas ref={canvas} aria-hidden="true" />
  </div>;
}

export default function Proofread({ page, text, lines, t, close, save }: {
  page: ScanSource; text: string; lines: OcrLine[]; t: Translate;
  close: () => void; save: (text: string) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(() => text.split(/\r?\n/));
  const [index, setIndex] = useState(0);
  const [blob, setBlob] = useState<Blob>();
  const [image, setImage] = useState<HTMLImageElement>();
  const [failed, setFailed] = useState(false);
  const url = useObjectUrl(blob);
  const { original, edits } = page;
  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    const controller = new AbortController();
    void runJob({ kind: 'scanExport', pages: [{ original, edits }],
      options: { format: 'image/jpeg', paper: 'original', quality: .95 } }, controller.signal)
      .then(([result]) => { if (!controller.signal.aborted) setBlob(result!.blob); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); dialog.close(); };
  }, [original, edits]);

  const current = lines[index]!;
  const low = lines.flatMap((item, i) => (item.confidence ?? 100) < 80 ? [i] : []);
  const joined = draft.join('\n');
  const tooLong = joined.length > 100_000 || draft.some(part => part.length > 4096);
  function change(value: string) {
    setDraft(values => values.map((item, i) => i === index ? value : item));
  }

  return <dialog ref={modal} className="scan-editor scan-proof" aria-labelledby="proof-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <header className="scan-editor-header">
      <h2 id="proof-title">{t('proofTitle')}</h2>
      <button type="button" className="icon-button" aria-label={t('cancel')} onClick={close}><X size={19} /></button>
    </header>
    <div className="scan-editor-body">
      <div className="proof-sheet">
        {failed ? <p role="alert">{t('previewUnavailable')}</p> : url ?
          <button type="button" aria-label={t('proofImage')} onClick={event => {
            if (!event.detail) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            const x = (event.clientX - bounds.left) / bounds.width;
            const y = (event.clientY - bounds.top) / bounds.height;
            const distance = (box: OcrLine) => Math.hypot(
              Math.max(0, box.x - x, x - box.x - box.width) * bounds.width,
              Math.max(0, box.y - y, y - box.y - box.height) * bounds.height);
            setIndex(lines.reduce((best, item, i) => distance(item) < distance(lines[best]!) ? i : best, 0));
          }} onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setIndex(Math.max(0, Math.min(lines.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
            }
          }}>
            <img alt="" src={url} onLoad={event => setImage(event.currentTarget)} onError={() => setFailed(true)} />
            <span className="proof-mark" style={{ left: current.x * 100 + '%', top: current.y * 100 + '%',
              width: current.width * 100 + '%', height: current.height * 100 + '%' }} />
          </button> : <p role="status">{t('preparing')}</p>}
      </div>
      <div className="panel proof-controls">
        <div className="section-line">
          <button type="button" className="icon-button" aria-label={t('proofPrevious')} disabled={!index}
            onClick={() => setIndex(index - 1)}><ChevronLeft size={19} /></button>
          <strong role="status">{t('proofLine')} {index + 1} / {lines.length}</strong>
          <button type="button" className="icon-button" aria-label={t('proofNext')} disabled={index === lines.length - 1}
            onClick={() => setIndex(index + 1)}><ChevronRight size={19} /></button>
        </div>
        {image && <Magnifier image={image} line={current} t={t} />}
        <label>{t('proofValue')}<textarea rows={3} spellCheck={false} autoCorrect="off" value={draft[index]}
          onChange={event => change(event.target.value.replace(/[\r\n]+/g, ' '))} /></label>
        <div className="library-buttons">
          {current.confidence !== undefined && <span className="hint">{t('proofScore')} {current.confidence}/100</span>}
          <button type="button" className="text-button" onClick={() => change(text.split(/\r?\n/)[index]!)}>
            {t('proofReset')}</button>
        </div>
        {low.length > 0 && <button type="button" className="text-button"
          onClick={() => setIndex(low.find(i => i > index) ?? low[0]!)}>{t('proofLow')} ({low.length})</button>}
        <p className="hint">{t('proofHint')}</p>
        {tooLong && <p className="warning" role="alert">{t('proofLength')}</p>}
      </div>
    </div>
    <footer className="scan-editor-footer">
      <button type="button" className="button secondary" onClick={close}>{t('cancel')}</button>
      <button type="button" className="button primary" disabled={tooLong} onClick={() => save(joined)}>{t('proofSave')}</button>
    </footer>
  </dialog>;
}
