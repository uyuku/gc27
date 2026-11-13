import { spawn } from 'node:child_process';

const procs = [
  spawn('node', ['--watch', 'server.mjs'], { stdio: 'inherit' }),
  spawn('npx', ['vite'], { stdio: 'inherit' }),
];

function shutdown(signal) {
  for (const proc of procs) {
    if (!proc.killed) proc.kill(signal);
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const proc of procs) {
  proc.on('exit', (code) => {
    if (code && code !== 0) {
      shutdown('SIGTERM');
    }
  });
}
