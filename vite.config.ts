import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // Relative paths so the build works from any folder (GitHub Pages serves it at /quiz-games/).
  base: './',
  // The Find the Difference Reel maker (find-the-difference.html) adds itself to the pages below.
  plugins: [react(), { name: 'find-the-difference-page', config: () => ({ build: { rollupOptions: { input: { findDiff: fileURLToPath(new URL('./find-the-difference.html', import.meta.url)) } } } }) }],
  // The voice worker loads the voice runtime with import(), which needs a module worker.
  worker: { format: 'es' },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Two pages: the quiz studio (index.html) and the Cup Shuffle Reel maker (cup-shuffle.html).
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        cupShuffle: fileURLToPath(new URL('./cup-shuffle.html', import.meta.url)),
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
