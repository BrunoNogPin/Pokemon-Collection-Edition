import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { rolldownOptions: { input: ['index.html', 'player.html'] } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});