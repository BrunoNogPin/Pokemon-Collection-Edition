import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // Sem arquivos embutidos no CSS: a política de segurança da página barra fontes em data:.
  build: { assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'player.html'] } },
  // Vigiar as pastas da pessoa seguraria arquivos de um jogo em preparo.
  server: { host: '127.0.0.1', port: 5173, strictPort: true, watch: { ignored: ['**/engines/**', '**/Roms/**', '**/saves/**', '**/forks/**'] } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});