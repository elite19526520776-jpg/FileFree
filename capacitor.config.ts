import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.filefree.app',
  appName: 'FileFree',
  webDir: 'dist',
  loggingBehavior: 'none',
  server: { androidScheme: 'https' },
};

export default config;
