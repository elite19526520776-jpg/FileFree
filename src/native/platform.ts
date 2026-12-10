export function nativePlatform() {
  const host = (globalThis as typeof globalThis & { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  const platform = host?.getPlatform?.();
  return platform === 'ios' || platform === 'android' ? platform : undefined;
}
