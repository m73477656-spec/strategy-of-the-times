import { defineConfig } from 'vite';

export default defineConfig({
  // Required for GitHub Pages project sites served from /<repository>/.
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});