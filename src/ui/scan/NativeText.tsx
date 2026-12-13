import { useEffect, useRef, useState } from 'react';
import { Copy, Download, ScanText } from 'lucide-react';
import type { Translate } from '../../i18n';
import { runJob } from '../../work/run';
import { download } from '../files';
import type { StudioPage, Transcript } from './types';

const languages = ['zh-Hans', 'zh-Hant', 'en-US'] as const;
type Language = typeof languages[number] | 'mixed';

export default function NativeText({ pages, t, batch, disabled, onBusy, update }: {
  pages: StudioPage[]; t: Translate; batch?: boolean; disabled?: boolean;
  onBusy: (value: boolean) => void; update: (id: number, result: Transcript) => void;
}) {
  const active = useRef<AbortController>(null);
  const [language, setLanguage] = useState<Language>('mixed');
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [message, setMessage] = useState<'scanOcrError' | 'scanOcrCopied' | 'cancelled'>();
  const [failed, setFailed] = useState<number[]>([]);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  const results = pages.map(page => page.transcript?.edits === page.edits ? page.transcript.text : undefined);
  const pending = pages.filter((_, index) => !batch || results[index] === undefined);
  const hasText = results.some(text => text?.trim());
  const combined = results.join('\n\f\n');
  const busy = !!progress;

  async function recognize() {
    if (active.current || !pending.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    onBusy(true);
    setProgress({ done: 0, total: pending.length });
    setMessage(undefined);
    setFailed([]);
    try {
      const { recognizeNative } = await import('../../native/mobile');
      for (const [index, { id, original, edits }] of pending.entries()) {
        signal.throwIfAborted();
        try {
          const [image] = await runJob({ kind: 'scanExport', pages: [{ original, edits }],
            options: { format: 'image/jpeg', paper: 'original', quality: .95 } }, signal);
          signal.throwIfAborted();
          if (!image) throw new Error();
          const text = await recognizeNative(image.blob, language === 'mixed' ? [...languages] : [language], signal);
          signal.throwIfAborted();
          update(id, { edits, text });
        } catch {
          signal.throwIfAborted();
          setFailed(previous => [...previous, id]);
        }
        setProgress({ done: index + 1, total: pending.length });
      }
    } catch {
      if (active.current === controller) setMessage(signal.aborted ? 'cancelled' : 'scanOcrError');
    } finally {
      if (active.current === controller) {
        active.current = null;
        setProgress(undefined);
        onBusy(false);
      }
    }
  }

  async function copy() {
    try {
      const { copyNative } = await import('../../native/mobile');
      await copyNative(combined);
      setMessage('scanOcrCopied');
    } catch { setMessage('scanOcrError'); }
  }

  return <div className="scan-native-text">
    {batch && <p className="hint">{t('scanOcrHint')}</p>}
    {pending.length > 0 && !busy && <div className="scan-batch">
      <label>{t('scanOcrLanguage')}<select value={language} disabled={disabled}
        onChange={event => setLanguage(event.target.value as Language)}>
        <option value="mixed">{t('scanOcrMixed')}</option>
        <option value="zh-Hans">{t('scanOcrSimplified')}</option><option value="zh-Hant">{t('scanOcrTraditional')}</option>
        <option value="en-US">English</option>
      </select></label>
      <button className="button secondary" type="button" disabled={disabled} onClick={() => void recognize()}>
        <ScanText size={17} />{batch ? t('scanOcrBatch') + ' (' + pending.length + ')' : t('scanOcr')}
      </button>
    </div>}
    {progress && <div className="row-actions"><span role="status">{t('scanOcrBusy')} {progress.done}/{progress.total}</span>
      <progress aria-label={t('scanOcrBusy')} value={progress.done} max={progress.total} />
      <button type="button" className="text-button" onClick={() => active.current?.abort()}>{t('cancel')}</button></div>}
    {message && <p className="hint" role="status">{t(message)}</p>}
    {pages.map(({ id, edits }, index) => {
      const text = results[index];
      const label = batch ? t('page') + ' ' + (index + 1) + ' · ' : '';
      return <div key={id}>
        {failed.includes(id) && <p className="warning" role="alert">{label}{t('scanOcrError')}</p>}
        {text !== undefined && <>
          {!text && <p className="hint">{t('scanOcrEmpty')}</p>}
          <label>{label}{t('scanOcrText')}<textarea value={text} rows={batch ? 3 : 5} disabled={busy || disabled}
            spellCheck={false} autoCorrect="off" onChange={event => {
              setMessage(undefined);
              update(id, { edits, text: event.target.value });
            }} /></label>
        </>}
      </div>;
    })}
    {hasText && !busy && <div className="row-actions">
      <button type="button" className="button secondary" disabled={disabled} onClick={() => void copy()}>
        <Copy size={16} />{t('scanOcrCopy')}</button>
      <button type="button" className="button secondary" disabled={disabled} onClick={() =>
        download('filefree-scan.txt', new Blob([combined], { type: 'text/plain' }))}><Download size={16} />TXT</button>
    </div>}
  </div>;
}
