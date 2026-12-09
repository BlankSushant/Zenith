import { spawn } from 'node:child_process';

const frontendPort = process.env.PORT || '3000';
const rawBackendPort =
  process.env.INTERNAL_API_PORT || process.env.BACKEND_PORT || '4000';
const backendPort =
  rawBackendPort === frontendPort
    ? frontendPort === '4000'
      ? '4001'
      : '4000'
    : rawBackendPort;

const isWindows = process.platform === 'win32';
const npxBin = isWindows ? 'npx.cmd' : 'npx';

const backend = spawn(npxBin, ['tsx', 'backend/server.ts'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    BACKEND_PORT: backendPort,
    INTERNAL_API_PORT: backendPort,
  },
});

const frontend = spawn(
  npxBin,
  ['vite', `--port=${frontendPort}`, '--host=0.0.0.0'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      BACKEND_PORT: backendPort,
      INTERNAL_API_PORT: backendPort,
    },
  }
);

let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  backend.kill('SIGTERM');
  frontend.kill('SIGTERM');
  setTimeout(() => process.exit(exitCode), 200);
}

backend.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[dev] Backend exited with code ${code}`);
    shutdown(code ?? 1);
  }
});

frontend.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[dev] Frontend exited with code ${code}`);
    shutdown(code ?? 1);
  }
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
