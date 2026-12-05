// Runs the API and the web app together for local development (npm run dev).
import { spawn } from 'node:child_process';

const apps = [
  { name: 'api', workspace: 'backend' },
  { name: 'web', workspace: 'frontend' },
];

const children = apps.map(({ name, workspace }) => {
  const child = spawn('npm', ['run', 'dev', '-w', workspace], { stdio: 'inherit', shell: true });
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
      shutdown(code);
    }
  });
  return child;
});

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
