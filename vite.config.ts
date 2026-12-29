import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // Relative paths so the build works from any folder (GitHub Pages serves it at /quiz-games/).
  base: './',
  plugins: [react()],
  // The voice worker loads the voice runtime with import(), which needs a module worker.
  worker: { format: 'es' },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Three pages: the quiz studio (index.html) and the Reel makers Cup Shuffle (cup-shuffle.html) and Spot the Odd One (spot-the-odd.html).
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        cupShuffle: fileURLToPath(new URL('./cup-shuffle.html', import.meta.url)),
        spotOdd: fileURLToPath(new URL('./spot-the-odd.html', import.meta.url)),
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
