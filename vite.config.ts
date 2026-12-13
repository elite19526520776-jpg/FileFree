import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { offline } from './build/offline.ts';
import { servePdfAssets } from './build/pdf-assets.ts';
import { ocrAssets } from './build/ocr-assets.ts';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  worker: { format: 'es' },
  plugins: [react(), tailwind(), servePdfAssets(), ocrAssets(), offline()],
  define: {
    __REPO_URL__: JSON.stringify(process.env.VITE_GITHUB_URL || ''),
    __VERSION__: JSON.stringify(version),
  },
});
