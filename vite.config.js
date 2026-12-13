// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained index.html: easy to host on GitHub Pages and to wrap with Capacitor.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  define: {
    __APP_VERSION__: JSON.stringify(process.env.VERSION_NAME || process.env.npm_package_version || '1.0.0'),
    __APP_BUILD__: JSON.stringify(Number(process.env.VERSION_CODE || 1)),
  },
  build: { target: 'es2020', assetsInlineLimit: 100000000 },
});
