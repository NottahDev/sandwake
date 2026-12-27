import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const online = process.env.VITE_ONLINE === '1'; // hosted build: separate cacheable files, multiplayer on
export default defineConfig({
  base: './', assetsInclude: ['**/*.bin'],
  plugins: online ? [] : [viteSingleFile({ removeViteModuleLoader: true })],
  build: { target: 'es2022', assetsInlineLimit: online ? 4096 : 1e8, chunkSizeWarningLimit: 1e5, cssCodeSplit: false },
  server: { host: '127.0.0.1', port: 5173 },
});
