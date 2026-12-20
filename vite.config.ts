import { defineConfig } from 'vite';

// Base path matches the GitHub Pages project site URL:
// https://<user>.github.io/TideModeler/
export default defineConfig({
  base: '/TideModeler/',
  build: {
    target: 'es2022',
  },
});