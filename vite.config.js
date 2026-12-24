import { defineConfig } from 'vite';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, rmSync, readFileSync, writeFileSync } from 'fs';
import vue from '@vitejs/plugin-vue';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(__dirname, 'dist');

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup/popup.html'),
        background: resolve(__dirname, 'src/background/background.js'),
        content: resolve(__dirname, 'src/content/content.js'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name][extname]',
      },
    },
  },
  publicDir: 'public',
  plugins: [
    vue(),
    {
      name: 'fix-extension-paths',
      closeBundle() {
        const srcPath = resolve(distDir, 'src/popup/popup.html');
        const destPath = resolve(distDir, 'popup.html');
        
        if (existsSync(srcPath)) {
          let html = readFileSync(srcPath, 'utf-8');
          // Fix paths - make them relative without leading slash
          html = html.replace(/(src|href)="[^"]*\/([^"\/]+)"/g, '$1="./$2"');
          writeFileSync(destPath, html);
          rmSync(resolve(distDir, 'src'), { recursive: true, force: true });
        }
      },
    },
  ],
});
