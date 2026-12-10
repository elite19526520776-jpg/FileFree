import { useEffect, useRef, useState } from 'react';
import { Copy, Download, ScanText } from 'lucide-react';
import type { ScanSource } from '../../core/scan/scan';
import type { Translate } from '../../i18n';
import { runJob } from '../../work/run';
import { download } from '../files';

export default function NativeText({ page, t }: { page: ScanSource; t: Translate }) {
  const active = useRef<AbortController>(null);
  const [language, setLanguage] = useState('mixed');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<'scanOcrError' | 'scanOcrEmpty' | 'scanOcrCopied' | 'cancelled'>();
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  async function recognize() {
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage(undefined);
    setText('');
    try {
      const { recognizeNative } = await import('../../native/mobile');
      const [image] = await runJob({ kind: 'scanExport', pages: [page],
        options: { format: 'image/jpeg', paper: 'original', quality: .95 } }, controller.signal);
      controller.signal.throwIfAborted();
      if (!image) throw new Error();
      const languages = language === 'mixed' ? ['zh-Hans', 'zh-Hant', 'en-US'] as const :
        [language as 'zh-Hans' | 'zh-Hant' | 'en-US'];
      const result = await recognizeNative(image.blob, [...languages], controller.signal);
      setText(result);
      if (!result) setMessage('scanOcrEmpty');
    } catch {
      if (active.current === controller) setMessage(controller.signal.aborted ? 'cancelled' : 'scanOcrError');
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  }

  async function copy() {
    try {
      const { copyNative } = await import('../../native/mobile');
      await copyNative(text);
      setMessage('scanOcrCopied');
    } catch { setMessage('scanOcrError'); }
  }

  return <div className="scan-native-text">
    <label>{t('scanOcrLanguage')}<select value={language} disabled={busy} onChange={event => setLanguage(event.target.value)}>
      <option value="mixed">{t('scanOcrMixed')}</option>
      <option value="zh-Hans">{t('scanOcrSimplified')}</option><option value="zh-Hant">{t('scanOcrTraditional')}</option>
      <option value="en-US">English</option>
    </select></label>
    <button className="button secondary" type="button" disabled={busy} onClick={() => void recognize()}>
      <ScanText size={17} />{t('scanOcr')}
    </button>
    {busy && <div className="row-actions"><span role="status">{t('scanOcrBusy')}</span>
      <button type="button" className="text-button" onClick={() => active.current?.abort()}>{t('cancel')}</button></div>}
    {message && <p className="hint" role="status">{t(message)}</p>}
    {text && <>
      <label>{t('scanOcrText')}<textarea value={text} rows={5} onChange={event => setText(event.target.value)} /></label>
      <div className="row-actions">
        <button type="button" className="button secondary" onClick={() => void copy()}><Copy size={16} />{t('scanOcrCopy')}</button>
        <button type="button" className="button secondary" onClick={() =>
          download('filefree-scan.txt', new Blob([text], { type: 'text/plain' }))}><Download size={16} />TXT</button>
      </div>
    </>}
  </div>;
}
