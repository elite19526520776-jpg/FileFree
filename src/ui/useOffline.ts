import { useEffect, useState } from 'react';
import { nativePlatform } from '../native/platform';

type InstallEvent = Event & { prompt: () => Promise<unknown> };

export function useOffline() {
  const native = nativePlatform();
  const supported = !native && import.meta.env.PROD && 'serviceWorker' in navigator;
  const [status, setStatus] = useState<'ready' | 'pending' | 'unavailable'>(native ? 'ready' : supported ? 'pending' : 'unavailable');
  const [installEvent, setInstallEvent] = useState<InstallEvent>();
  useEffect(() => {
    if (native) void import('../native/mobile').then(module => module.clearExpiredNativeShares()).catch(() => {});
  }, [native]);
  useEffect(() => {
    if (!supported) return;
    let active = true;
    const controllerChanged = () => {
      if (active && navigator.serviceWorker.controller) setStatus('ready');
    };
    const capture = (event: Event) => { event.preventDefault(); setInstallEvent(event as InstallEvent); };
    const installed = () => setInstallEvent(undefined);
    navigator.serviceWorker.addEventListener('controllerchange', controllerChanged);
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', installed);
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').then(registration => {
      controllerChanged();
      const installing = registration.installing;
      if (installing) installing.addEventListener('statechange', () => {
        if (active && installing.state === 'redundant' && !navigator.serviceWorker.controller) setStatus('unavailable');
      });
      else if (!registration.active && !registration.waiting && active) setStatus('unavailable');
    }).catch(() => { if (active) setStatus('unavailable'); });
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('controllerchange', controllerChanged);
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', installed);
    };
  }, [supported]);

  return {
    status,
    native,
    install: installEvent ? () => {
      setInstallEvent(undefined);
      return installEvent.prompt().catch(() => undefined);
    } : undefined,
  };
}
