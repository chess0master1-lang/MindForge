import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { swPlugin } from './scripts/sw-plugin';

export default defineConfig({
  base: process.env.MF_BASE || './',
  plugins: [preact(), swPlugin()],
  build: { target: 'es2020', cssCodeSplit: false, sourcemap: false, chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 120000 },
} as any);
