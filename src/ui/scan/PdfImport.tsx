import { useEffect, useRef, useState } from 'react';
import { FileInput, X } from 'lucide-react';
import { parsePages } from '../../core/pages';
import type { Translate } from '../../i18n';
import { useJob } from '../useJob';

export default function PdfImport({ file, slots, t, close, receive }: {
  file: File; slots: number; t: Translate; close: () => void; receive: (files: File[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [count, setCount] = useState(0);
  const [range, setRange] = useState('');
  const runner = useJob();
  const start = useRef(runner.start);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    void start.current({ kind: 'inspect', file }, 'preparing', total => {
      setCount(total);
      setRange(total === 1 ? '1' : '1-' + Math.min(slots, total));
    });
    return () => modal.close();
  }, [file, slots]);

  const normalized = range.replace(/[–—]/g, '-');
  let length = 0;
  try { length = parsePages(normalized, count).length; } catch { /* Invalid until the user finishes typing. */ }
  const valid = length > 0 && length <= slots;
  function importPages() {
    if (!valid || runner.busy) return;
    void runner.start({ kind: 'pdfImage', file, range: normalized, format: 'image/jpeg', edge: 2400 },
      'working', images => receive(images.map(image => new File([image.blob], image.name, { type: 'image/jpeg' }))));
  }
  return <dialog className="scan-editor scan-pdf-import" ref={dialog} aria-labelledby="scan-pdf-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <header className="scan-editor-header"><h2 id="scan-pdf-title">{t('scanPdfOpen')}</h2>
      <button type="button" className="icon-button" aria-label={t('cancel')} onClick={close}><X size={20} /></button>
    </header>
    <div className="panel">
      <strong>{file.name}</strong>
      {count > 0 && <>
        <p className="hint">{t('scanCount')} · {count} / {t('scanPdfRemaining')} · {slots}</p>
        <label>{t('scanPdfPages')}<input maxLength={100} value={range} disabled={!!runner.busy}
          aria-invalid={!valid} onChange={event => setRange(event.target.value)} /></label>
        {!valid && <p className="warning">{t('scanPdfError')}</p>}
        <p className="hint">{t('scanPdfHint')}</p>
      </>}
      {runner.error && <p role="alert" className="warning">{t(runner.error === 'pdf' ? 'pdfError' : runner.error)}</p>}
      {runner.busy && <div role="status" className="job-status">{t(runner.busy)}
        <progress aria-label={t(runner.busy)} value={runner.status?.done} max={runner.status?.total} />
      </div>}
      <div className="row-actions">
        <button type="button" className="button primary" disabled={!valid || !!runner.busy} onClick={importPages}>
          <FileInput size={17} />{t('scanPdfConfirm')}</button>
        <button type="button" className="button secondary" onClick={close}>{t('cancel')}</button>
      </div>
    </div>
  </dialog>;
}
