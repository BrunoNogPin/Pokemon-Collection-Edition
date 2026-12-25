import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { rolldownOptions: { input: ['index.html', 'player.html'] } },
  // Vigiar as pastas da pessoa seguraria arquivos de um jogo em preparo.
  server: { host: '127.0.0.1', port: 5173, strictPort: true, watch: { ignored: ['**/engines/**', '**/Roms/**', '**/saves/**'] } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});