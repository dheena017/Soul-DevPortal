import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { workspaceLoggerPlugin } from './Soul-DevPortal-Packages/logger/external/client/vite-plugin.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packagesRoot = path.resolve(__dirname, 'Soul-DevPortal-Packages');
const workspaceRoot = __dirname;
// Same order as server/shared/config.py: environment first, then projects.json, then the defaults
const portalSpec = readJson(path.join(workspaceRoot, 'projects.json'))?.devportal || {};
const clientPort = Number(process.env.SOUL_CLIENT_PORT || portalSpec.frontend_port || 5181);
const serverPort = Number(process.env.SOUL_SERVER_PORT || portalSpec.backend_port || 8008);

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function cleanReactPlugin() {
  const plugins = react({ disableOxcRecommendation: true });
  return plugins.map((p) => {
    if (p.name === 'vite:react-babel') {
      return {
        ...p,
        config() {
          return {
            oxc: {
              jsx: {
                runtime: 'automatic',
              },
            },
            optimizeDeps: {
              rolldownOptions: {},
            },
          };
        },
      };
    }
    return p;
  });
}

export default defineConfig({
  resolve: {
    alias: {
      '@workspace/logger': path.resolve(packagesRoot, 'logger', 'external', 'client', 'index.ts'),
      '@workspace/config/tailwind/tokens': path.resolve(packagesRoot, 'config', 'external', 'presets', 'tailwind', 'tokens.js'),
      '@workspace/config/tailwind/preset': path.resolve(packagesRoot, 'config', 'external', 'presets', 'tailwind', 'preset.js'),
      '@workspace/config': path.resolve(packagesRoot, 'config', 'external', 'presets', 'tailwind', 'tokens.js'),
      '@workspace/runner': path.resolve(packagesRoot, 'runner'),
    },
  },
  plugins: [
    tailwindcss(),
    cleanReactPlugin(),
    workspaceLoggerPlugin(),
    {
      // Node cuts off requests that take over 5 minutes to arrive, which would stop large Drive uploads
      name: 'allow-long-uploads',
      configureServer(server) {
        if (server.httpServer) server.httpServer.requestTimeout = 0;
      },
      configurePreviewServer(server) {
        server.httpServer.requestTimeout = 0;
      },
    },
  ],
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
  build: {
    outDir: 'client/dist',
    emptyOutDir: true,
  },
  preview: {
    port: clientPort,
  },
  server: {
    // This computer only: the page can read project files, notes and databases
    host: '127.0.0.1',
    port: clientPort,
    headers: process.env.VITE_ENABLE_SHARED_ARRAY_BUFFER === 'true'
      ? {
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
        }
      : undefined,
    watch: {
      ignored: [
        '**/*.db',
        '**/*.db-wal',
        '**/*.db-shm',
        '**/*.sqlite',
        '**/*.sqlite3',
        '**/*.log',
        '**/__pycache__/**',
        '**/server/data/**',
        '**/node_modules/**',
        '**/.git/**',
        // Thousands of files the portal page never imports; the backend reads them when asked
        '**/Soul-DevPortal-Projects/**',
        '**/Soul-DevPortal-games/**',
        '**/Soul-DevPortal-Reference-Repos/**',
        '**/release/**',
        '**/build-release/**',
        '**/dist/**',
        '**/standby/**',
      ],
    },
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${serverPort}`,
        changeOrigin: true,
        ws: true,
        // Tells the backend who is really calling, so only this computer can use the terminal
        xfwd: true,
      },
    },
    fs: {
      allow: [workspaceRoot],
      // Vite's own defaults, plus databases
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '*.{db,db-wal,db-shm,sqlite,sqlite3}'],
    },
  },
});
