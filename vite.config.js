import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { dataFiles } from './scripts/data-files.mjs';

export default defineConfig({
  base: './',
  plugins: [dataFiles(fileURLToPath(new URL('./src/data', import.meta.url)))],
  server: { host: 'localhost', port: 5173, strictPort: true },
  build: { target: 'esnext', chunkSizeWarningLimit: 900 },
});
