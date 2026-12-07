import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Builds the editor bundle straight into the editor plugin's media folder.
// 'editor-api' is provided by Joomla through its import map, so it stays external.
export default defineConfig({
  build: {
    outDir: 'extensions/plg_editors_gjsbuilder/media',
    emptyOutDir: false,
    sourcemap: true,
    minify: true,
    target: 'es2022',
    lib: {
      entry: resolve(import.meta.dirname, 'editor/src/main.ts'),
      formats: ['es'],
      fileName: () => 'js/gjsbuilder-editor.js',
      cssFileName: 'css/gjsbuilder-editor',
    },
    rollupOptions: {
      external: ['editor-api'],
    },
  },
  test: {
    include: ['editor/test/**/*.test.ts'],
    environment: 'node',
  },
});
