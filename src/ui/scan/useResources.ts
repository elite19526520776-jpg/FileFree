import { useEffect, useState } from 'react';
import type { OcrLanguage } from '../../ocr';

type Resources = { language: OcrLanguage; downloadBytes: number; cachedBytes: number };
const resourcesChanged = 'filefree:ocr-changed';

export function useResources(language: OcrLanguage, vision: boolean) {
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

export function refreshResources() { window.dispatchEvent(new Event(resourcesChanged)); }
