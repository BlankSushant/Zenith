import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function isPortListening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    const done = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(250);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

const BACKEND_STATE_KEY = '__zenithSeparateBackendState__';

interface BackendPluginState {
  spawnedBackend: ChildProcess | null;
  startingPromise: Promise<void> | null;
}

function getBackendState(): BackendPluginState {
  const g = globalThis as Record<string, unknown>;
  if (!g[BACKEND_STATE_KEY]) {
    g[BACKEND_STATE_KEY] = {
      spawnedBackend: null,
      startingPromise: null,
    };
  }
  return g[BACKEND_STATE_KEY] as BackendPluginState;
}

function ensureSeparateBackendPlugin(backendPort: number): Plugin {
  const state = getBackendState();

  const ensureBackend = async () => {
    if (await isPortListening(backendPort)) return;
    if (state.startingPromise) {
      await state.startingPromise;
      return;
    }

    state.startingPromise = (async () => {
      try {
        if (await isPortListening(backendPort)) return;
        if (
          state.spawnedBackend &&
          state.spawnedBackend.exitCode === null &&
          !state.spawnedBackend.killed
        ) {
          for (let i = 0; i < 80; i += 1) {
            if (await isPortListening(backendPort)) return;
            await new Promise((r) => setTimeout(r, 150));
          }
          return;
        }

        const cwd = process.cwd();
        const tsxCli = path.resolve(cwd, 'node_modules', 'tsx', 'dist', 'cli.mjs');
        const logFd = fs.openSync('/tmp/zenith-backend.log', 'a');

        state.spawnedBackend = spawn(
          process.execPath,
          [tsxCli, path.resolve(cwd, 'backend', 'server.ts')],
          {
            cwd,
            stdio: ['ignore', logFd, logFd],
            env: {
              ...process.env,
              BACKEND_PORT: String(backendPort),
              INTERNAL_API_PORT: String(backendPort),
            },
          }
        );

        state.spawnedBackend.on('error', (err) => {
          console.error('[vite-plugin] Failed to start backend:', err);
          state.spawnedBackend = null;
        });

        state.spawnedBackend.once('exit', () => {
          state.spawnedBackend = null;
        });

        for (let i = 0; i < 80; i += 1) {
          if (await isPortListening(backendPort)) return;
          await new Promise((r) => setTimeout(r, 150));
        }
      } finally {
        state.startingPromise = null;
      }
    })();

    await state.startingPromise;
  };

  return {
    name: 'ensure-separate-backend',
    apply: 'serve',
    configureServer(server) {
      const stopBackend = () => {
        if (state.spawnedBackend && !state.spawnedBackend.killed) {
          state.spawnedBackend.kill('SIGTERM');
          state.spawnedBackend = null;
        }
      };

      server.httpServer?.once('close', stopBackend);
      process.once('SIGTERM', stopBackend);
      process.once('SIGINT', stopBackend);

      // Ensure separate backend is listening before Vite proxies /api or /api-docs
      server.middlewares.use(async (req, _res, next) => {
        const url = req.url || '';
        if (url.startsWith('/api')) {
          try {
            await ensureBackend();
          } catch (err) {
            console.error('[vite-plugin] Backend ensure error:', err);
          }
        }
        next();
      });

      void ensureBackend();
    },
  };
}

export default defineConfig(() => {
  const cwd = process.cwd();
  const frontendPort = Number(process.env.PORT || 3000);
  const rawBackendPort = Number(
    process.env.INTERNAL_API_PORT || process.env.BACKEND_PORT || 4000
  );
  const backendPort =
    !Number.isFinite(rawBackendPort) ||
    rawBackendPort <= 0 ||
    rawBackendPort === frontendPort
      ? frontendPort === 4000
        ? 4001
        : 4000
      : rawBackendPort;

  return {
    plugins: [
      react(),
      tailwindcss(),
      ensureSeparateBackendPlugin(backendPort),
    ],
    resolve: {
      alias: {
        '@': path.resolve(cwd, '.'),
      },
    },
    server: {
      port: frontendPort,
      strictPort: true,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${backendPort}`,
          changeOrigin: true,
        },
        '/api-docs': {
          target: `http://127.0.0.1:${backendPort}`,
          changeOrigin: true,
        },
      },
    },
  };
});
