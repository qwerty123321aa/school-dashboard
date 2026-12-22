import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  publicDir: false,
  build: { target: ['es2022', 'safari16.4', 'chrome109'], assetsInlineLimit: 0 },
  server: { fs: { deny: ['.env', '.env.*', '**/*.{pem,crt,schoolbackup,jks,keystore}', '**/.git/**'] } },
});
