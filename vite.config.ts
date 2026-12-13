import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {transformSync} from 'esbuild';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Generates a self-contained single-file HTML ready for GitHub Pages (docs/index.html)
      // and direct single-file download (stand-pong.html).
      {
        name: 'build-standalone-html',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const indexPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(indexPath)) {
            return;
          }

          let html = fs.readFileSync(indexPath, 'utf-8');

          // Inline bundled stylesheets
          html = html.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\.?\/assets\/[^"']+)["'][^>]*>/gi,
            (_match, href: string) => {
              const cssPath = path.join(distDir, href.replace(/^\.?\//, ''));
              if (!fs.existsSync(cssPath)) return '';
              const css = fs.readFileSync(cssPath, 'utf-8').replace(/<\/style/gi, '<\\/style');
              return `<style>${css}</style>`;
            }
          );

          // Read and base64-encode background music MP3 if present
          const mp3Path = path.resolve(
            __dirname,
            'public/assets/aistudio/Steel_Ball_Run_OP__Holy_Steel_spotdown.org_25330b45.mp3'
          );
          let bgmBootstrap = '<script>window.__STAND_PONG_STANDALONE__ = true;</script>';
          if (fs.existsSync(mp3Path)) {
            const mp3Base64 = fs.readFileSync(mp3Path).toString('base64');
            bgmBootstrap = `<script>window.__STAND_PONG_STANDALONE__ = true; window.__STAND_PONG_BGM_DATA_URI__ = "data:audio/mpeg;base64,${mp3Base64}";</script>`;
          }

          // Inline bundled JS as classic IIFE script so it executes cleanly on GitHub Pages or file://
          html = html.replace(
            /<script\b[^>]*type=["']module["'][^>]*src=["'](\.?\/assets\/[^"']+)["'][^>]*><\/script>/gi,
            (_match, src: string) => {
              const jsPath = path.join(distDir, src.replace(/^\.?\//, ''));
              if (!fs.existsSync(jsPath)) return '';
              const rawJs = fs.readFileSync(jsPath, 'utf-8');
              const iife = transformSync(rawJs, {
                format: 'iife',
                target: 'es2020',
                minify: false,
              });
              const safeJs = iife.code.replace(/<\/script/gi, '<\\/script');
              return `${bgmBootstrap}\n<script>${safeJs}</script>`;
            }
          );

          fs.writeFileSync(path.join(distDir, 'stand-pong.html'), html, 'utf-8');
          const publicAistudioDir = path.resolve(__dirname, 'public/assets/aistudio');
          fs.mkdirSync(publicAistudioDir, {recursive: true});
          fs.writeFileSync(path.join(publicAistudioDir, 'index.html'), html, 'utf-8');
          const docsDir = path.resolve(__dirname, 'docs');
          fs.mkdirSync(docsDir, {recursive: true});
          fs.writeFileSync(path.join(docsDir, 'index.html'), html, 'utf-8');
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
