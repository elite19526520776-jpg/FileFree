import { useEffect, useRef, useState } from 'react';
import { Copy, Download, HardDrive, ScanText, Trash2 } from 'lucide-react';
import { printBytes } from '../../i18n';
import type { Translate } from '../../i18n';
import { nativePlatform } from '../../native/platform';
import type { OcrLanguage } from '../../ocr';
import { runJob } from '../../work/run';
import { download } from '../files';
import type { StudioPage, Transcript } from './types';

type Session = Awaited<ReturnType<typeof import('../../ocr').createOcrSession>>;
type Resources = { language: OcrLanguage; downloadBytes: number; cachedBytes: number };
const resourcesChanged = 'filefree:ocr-changed';

function useResources(language: OcrLanguage, vision: boolean) {
  const [resources, setResources] = useState<Resources>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (vision) return;
    let current = true;
    const refresh = () => {
      setResources(undefined);
      setFailed(false);
      setRevision(value => value + 1);
    };
    window.addEventListener(resourcesChanged, refresh);
    void import('../../ocr').then(module => module.getOcrStatus(language)).then(status => {
      if (current) { setResources({ language, ...status }); setFailed(false); }
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; window.removeEventListener(resourcesChanged, refresh); };
  }, [language, revision, vision]);
  return { status: resources?.language === language ? resources : undefined, failed };
}

function refreshResources() { window.dispatchEvent(new Event(resourcesChanged)); }

export default function NativeText({ pages, t, batch, disabled, onBusy, update }: {
  pages: StudioPage[]; t: Translate; batch?: boolean; disabled?: boolean;
  onBusy: (value: boolean) => void; update: (id: number, result: Transcript) => void;
}) {
  const active = useRef<AbortController>(null);
  const platform = nativePlatform();
  const vision = platform === 'ios';
  const locale = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
  const [language, setLanguage] = useState<OcrLanguage>(vision || locale === 'zh-CN' ? 'mixed' : 'en-US');
  const { status, failed: resourceError } = useResources(language, vision);
  const [clearing, setClearing] = useState(false);
  const [percent, setPercent] = useState(0);
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [message, setMessage] = useState<'scanOcrError' | 'scanOcrCopied' | 'cancelled' | 'scanOcrCopyError' |
    'scanOcrRemoved' | 'scanOcrUnavailable'>();
  const [failed, setFailed] = useState<number[]>([]);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  const results = pages.map(page => page.transcript?.edits === page.edits ? page.transcript.text : undefined);
  const pending = pages.filter((_, index) => !batch || results[index] === undefined);
  const hasText = results.some(text => text?.trim());
  const combined = results.join('\n\f\n');
  const busy = !!progress;
  const downloadBytes = status?.downloadBytes ?? 0;

  async function clearResources() {
    setClearing(true);
    try {
      const { clearOcrCache } = await import('../../ocr');
      await clearOcrCache();
      setMessage('scanOcrRemoved');
      refreshResources();
    } catch { setMessage('scanOcrUnavailable'); }
    finally { setClearing(false); }
  }

  async function recognize() {
    if (active.current || !pending.length || (!vision && !status)) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    onBusy(true);
    setProgress({ done: 0, total: pending.length });
    setMessage(undefined);
    setFailed([]);
    setPreparing(!vision);
    setPercent(0);
    let session: Session | undefined;
    try {
      const native = vision ? await import('../../native/mobile') : undefined;
      if (!native) {
        const { createOcrSession, getOcrStatus } = await import('../../ocr');
        // Another tab may have cleared a language since the button was drawn.
        if ((await getOcrStatus(language)).downloadBytes > downloadBytes) return;
        signal.throwIfAborted();
        session = await createOcrSession(language, signal, value => setPercent(Math.round(value * 100)));
        setPreparing(false);
      }
      for (const [index, { id, original, edits }] of pending.entries()) {
        signal.throwIfAborted();
        setPercent(0);
        try {
          const [image] = await runJob({ kind: 'scanExport', pages: [{ original, edits }],
            options: { format: 'image/jpeg', paper: 'original', quality: .95 } }, signal);
          signal.throwIfAborted();
          if (!image) throw new Error();
          const lines = native ? await native.recognizeNative(image.blob,
            language === 'mixed' ? ['zh-Hans', 'zh-Hant', 'en-US'] : [language], signal) :
            await session!.recognize(image.blob);
          signal.throwIfAborted();
          update(id, { edits, lines, text: lines.map(line => line.text).join('\n') });
        } catch {
          signal.throwIfAborted();
          setFailed(previous => [...previous, id]);
        }
        setProgress({ done: index + 1, total: pending.length });
      }
    } catch {
      if (active.current === controller) setMessage(signal.aborted ? 'cancelled' : vision ? 'scanOcrError' : 'scanOcrUnavailable');
    } finally {
      session?.close();
      if (!vision) refreshResources();
      if (active.current === controller) {
        active.current = null;
        setProgress(undefined);
        onBusy(false);
      }
    }
  }

  async function copy() {
    try {
      if (vision) await (await import('../../native/mobile')).copyNative(combined);
      else await navigator.clipboard.writeText(combined);
      setMessage('scanOcrCopied');
    } catch { setMessage('scanOcrCopyError'); }
  }

  return <div className="scan-native-text">
    {batch && pages.length > 0 && <p className="hint">{t('scanOcrHint')}</p>}
    {pending.length > 0 && !busy && <div className="scan-batch">
      <label>{t('scanOcrLanguage')}<select value={language} disabled={disabled}
        onChange={event => { setMessage(undefined); setLanguage(event.target.value as OcrLanguage); }}>
        <option value="mixed">{t('scanOcrMixed')}</option>
        <option value="zh-Hans">{t('scanOcrSimplified')}</option><option value="zh-Hant">{t('scanOcrTraditional')}</option>
        <option value="en-US">{t('scanEnglish')}</option>
      </select></label>
      <button className="button secondary" type="button" disabled={disabled || clearing || (!vision && !status)} onClick={() => void recognize()}>
        <ScanText size={17} />{downloadBytes ? t(platform ? 'scanOcrLoad' : 'scanOcrDownload') + ' · ' + printBytes(downloadBytes, locale) :
          batch ? t('scanOcrBatch') + ' (' + pending.length + ')' : t('scanOcr')}
      </button>
    </div>}
    {!vision && !busy && <>
      {downloadBytes > 0 && pending.length > 0 && !platform && <p className="hint">{t('scanOcrResourceHint')}</p>}
      {resourceError && <p role="alert" className="warning">{t('scanOcrUnavailable')}
        <button type="button" className="text-button" onClick={refreshResources}>{t('scanOcrRetry')}</button></p>}
      {platform && pending.length > 0 && <p className="hint">{t('scanOcrBundled')}</p>}
      {!platform && status && <details className="ocr-resources">
        <summary><HardDrive size={15} /> {t('scanOcrResources')}</summary>
        {status.cachedBytes > 0 ? <div className="row-actions">
          <span>{t('scanOcrCached')} · {printBytes(status.cachedBytes, locale)}</span>
          <button className="button secondary" type="button" disabled={disabled || clearing} onClick={() => void clearResources()}>
            <Trash2 size={16} />{t('scanOcrDelete')}</button>
        </div> : <p>{t('scanOcrEmptyCache')}</p>}
      </details>}
    </>}
    {progress && <div className="row-actions"><span role="status">{t(preparing ? 'scanOcrPreparing' : 'scanOcrBusy')} {progress.done}/{progress.total}</span>
      <progress aria-label={t('scanOcrBusy')} value={preparing ? percent : progress.done + percent / 100} max={preparing ? 100 : progress.total} />
      <button type="button" className="text-button" onClick={() => active.current?.abort()}>{t('cancel')}</button></div>}
    {message && <p className="hint" role="status">{t(message)}</p>}
    {pages.map(({ id, edits }, index) => {
      const text = results[index];
      const label = batch ? t('page') + ' ' + (index + 1) + ' · ' : '';
      return <div key={id}>
        {failed.includes(id) && <p className="warning" role="alert">{label}{t('scanOcrError')}</p>}
        {text !== undefined && <>
          {!text && <p className="hint">{t('scanOcrEmpty')}</p>}
          <label>{label}{t('scanOcrText')}<textarea value={text} rows={batch ? 3 : 5} maxLength={100000} disabled={busy || disabled}
            spellCheck={false} autoCorrect="off" onChange={event => {
              setMessage(undefined);
              update(id, { edits, text: event.target.value, lines: pages[index]?.transcript?.lines });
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
