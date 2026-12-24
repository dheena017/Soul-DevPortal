const { spawn } = require('node:child_process');
const path = require('node:path');
const electronPath = require('electron');

const workspaceRoot = path.resolve(__dirname, '..');
const env = { ...process.env };
// Remove ELECTRON_RUN_AS_NODE so Electron boots as a GUI app instead of plain Node.
delete env.ELECTRON_RUN_AS_NODE;

const args = [path.join(__dirname, 'avatar-standalone.cjs'), ...process.argv.slice(2)];
const child = spawn(electronPath, args, {
  cwd: workspaceRoot,
  stdio: 'inherit',
  env,
  windowsHide: false,
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
