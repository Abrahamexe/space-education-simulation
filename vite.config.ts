import { defineConfig } from 'vite';

// Space Telescope Live's current-observation feed and the MAST archive API send
// no CORS headers: the browser asks this server (/stl/hubble, /stl/webb,
// /mast/invoke), which asks the site. MAST's preview images load directly.
const stlProxy = {
  '/stl': {
    target: 'https://spacetelescopelive.org',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/stl\/(hubble|webb)\b.*$/, '/api/get/$1'),
    headers: { endpoint: 'current' },
  },
  '/mast/invoke': {
    target: 'https://mast.stsci.edu',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/mast\/invoke/, '/api/v0/invoke'),
  },
};

export default defineConfig({
  // Shaders are imported as raw strings (`./x.glsl?raw`), no plugin needed.
  assetsInclude: ['**/*.glsl'],
  server: {
    port: 5173,
    open: false,
    proxy: stlProxy,
  },
  preview: { proxy: stlProxy },
  // Module workers: they share modules that use top-level await (src/i18n/core.ts).
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
});
