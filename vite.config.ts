import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

const VERCEL_DEV_MODULE_PREFIXES = ['src/', '@vite/', '@react-refresh', 'node_modules/', '@id/', '@fs/'];

function vercelDevRewriteRecovery() {
  return {
    name: 'vercel-dev-rewrite-recovery',
    configureServer(server: { middlewares: { use: (handler: (request: { url?: string }, response: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((request, _response, next) => {
        if (request.url?.startsWith('/index.html?')) {
          const originalPath = new URL(request.url, 'http://localhost').searchParams.get('path');
          if (originalPath && VERCEL_DEV_MODULE_PREFIXES.some((prefix) => originalPath.startsWith(prefix))) request.url = `/${originalPath}`;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    vercelDevRewriteRecovery(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: { maximumFileSizeToCacheInBytes: 4 * 1024 * 1024 },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'powderpilot-icon.svg', 'pwa-maskable-512x512.png'],
      manifest: {
        name: 'PowderPilot',
        short_name: 'PowderPilot',
        id: '/',
        description: 'A warm morning ski planner for nine Colorado mountains, with forecasts and static trail guides.',
        theme_color: '#10211C',
        background_color: '#10211C',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        categories: ['weather', 'travel', 'sports'],
        shortcuts: [
          { name: 'Open planner', short_name: 'Planner', url: '/?view=map' },
          { name: 'Favorites', short_name: 'Favorites', url: '/favorites' },
        ],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  optimizeDeps: {
    // maplibre-gl ships its worker as a sibling module; prebundling can orphan it in dev.
    exclude: ['maplibre-gl'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
});
