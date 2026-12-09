import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { offline } from './build/offline.ts';
import { servePdfAssets } from './build/pdf-assets.ts';

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  worker: { format: 'es' },
  plugins: [react(), tailwind(), servePdfAssets(), offline()],
  define: {
    __REPO_URL__: JSON.stringify(process.env.VITE_GITHUB_URL || ''),
    __VERSION__: JSON.stringify(process.env.npm_package_version || '0.1.0'),
  },
});
