import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import fs from 'fs';

const projectRoot = fs.existsSync(process.cwd())
  ? fs.realpathSync(process.cwd())
  : process.cwd();

export default defineConfig({
  root: projectRoot,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'جيم برو — إدارة الجيم والحجز',
        short_name: 'جيم برو',
        description: 'منظومة متكاملة لإدارة الجيم، الاشتراكات، الحضور بالـ QR، والخزينة',
        theme_color: '#12171d',
        background_color: '#12171d',
        display: 'standalone',
        dir: 'rtl',
        lang: 'ar',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(projectRoot, 'src'),
    },
  },
  optimizeDeps: {
    exclude: ['html5-qrcode'],
  },
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.{ts,tsx}'],
  },
});
