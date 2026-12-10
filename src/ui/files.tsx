import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Download, File, X } from 'lucide-react';
import { dictionary, printBytes } from '../i18n';
import { nativePlatform } from '../native/platform';
import type { Language, Translate } from '../i18n';
import type { Output } from '../work/protocol';

export function move<T>(items: readonly T[], index: number, offset: number) {
  const result = [...items];
  const target = index + offset;
  if (target >= 0 && target < result.length) [result[index], result[target]] = [result[target]!, result[index]!];
  return result;
}

export function useObjectUrl(blob?: Blob) {
  const [value, setValue] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) {
      setValue(undefined);
      return;
    }
    const url = URL.createObjectURL(blob);
    setValue({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return blob && value?.blob === blob ? value.url : undefined;
}

export function download(name: string, blob: Blob) {
  if (nativePlatform()) {
    void import('../native/mobile').then(({ saveNative }) => saveNative(name, blob)).catch(() => {
      const language = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
      window.alert(dictionary[language].scanNativeSaveError);
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  try { anchor.click(); } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export function FileList({ items, change, t, language }: {
  items: File[]; change: (files: File[]) => void; t: Translate; language: Language;
}) {
  return <div className="file-selection">
    <div className="section-line"><h2>{t('selected')} <span>({items.length})</span></h2>
      <button className="text-button" onClick={() => change([])}>{t('clear')}</button></div>
    <ul className="rows">
      {items.map((file, index) => <li key={index}>
        <File size={19} className="muted" aria-hidden="true" /><div className="row-label"><strong>{file.name}</strong><small>{printBytes(file.size, language)}</small></div>
        {items.length > 1 && <>
          <button className="icon-button" disabled={index === 0} aria-label={t('earlier') + ' ' + file.name} onClick={() => change(move(items, index, -1))}><ArrowUp size={17} /></button>
          <button className="icon-button" disabled={index === items.length - 1} aria-label={t('later') + ' ' + file.name} onClick={() => change(move(items, index, 1))}><ArrowDown size={17} /></button>
        </>}
        <button className="icon-button" aria-label={t('remove') + ' ' + file.name} onClick={() => change(items.filter((_, item) => item !== index))}><X size={17} /></button>
      </li>)}
    </ul>
  </div>;
}

function Result({ item, t, language, disabled, targetMiss }: {
  item: Output; t: Translate; language: Language; disabled: boolean; targetMiss?: string;
}) {
  const before = useObjectUrl(item.before);
  const url = useObjectUrl(item.after);
  const difference = item.originalBytes ? (item.originalBytes - item.blob.size) / item.originalBytes : undefined;
  const ratio = difference === undefined ? '' :
    difference === 0 ? t('same') :
      new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 }).format(Math.abs(difference)) +
      ' ' + t(difference > 0 ? 'reduction' : 'growth');
  return <li className="result-item">
    {url && <div className="compare">{before && <figure><img src={before} alt={t('before') + ' ' + item.name} loading="lazy" /><figcaption>{t('before')}</figcaption></figure>}<figure><img src={url} alt={t('after') + ' ' + item.name} loading="lazy" /><figcaption>{t('after')}</figcaption></figure></div>}
    {!url && item.originalBytes && !item.after && <p className="empty">{t('previewUnavailable')}</p>}
    <div className="result-body">
      <strong>{item.name}</strong>
      <p>{item.originalBytes ? printBytes(item.originalBytes, language) + ' → ' : ''}{printBytes(item.blob.size, language)}
        {ratio && ' · ' + ratio}{item.width && item.height ? ' · ' + item.width + ' × ' + item.height : ''}</p>
      {item.targetMet !== undefined && <p className={item.targetMet ? 'success' : 'warning'}>{item.targetMet ? t('targetOk') : (targetMiss ?? t('targetMiss'))}</p>}
      <button className="button secondary" disabled={disabled} onClick={() => download(item.name, item.blob)}><Download size={17} />{t('download')}</button>
    </div>
  </li>;
}

export function Results({ outputs, t, language, zip, disabled, archive, targetMiss }: {
  outputs: Output[]; t: Translate; language: Language; zip: () => void; disabled: boolean; archive?: Output; targetMiss?: string;
}) {
  return <section className="panel results" aria-labelledby="results-label">
    <div className="section-line"><h2 id="results-label">{t('completed')}</h2>
      {outputs.length > 1 && <button className="button secondary" disabled={disabled} onClick={archive ?
        () => download(archive.name, archive.blob) : zip}><Download size={17} />{t(archive ? 'saveZip' : 'downloadAll')}</button>}
    </div>
    <ul className="result-grid">{outputs.map((item, index) => <Result key={index} item={item} t={t} language={language} disabled={disabled} targetMiss={targetMiss} />)}</ul>
  </section>;
}
