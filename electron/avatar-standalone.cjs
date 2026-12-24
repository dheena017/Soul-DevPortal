/** Runs Soul's unified React overlay suite on Windows: npm run avatar */
const { app, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { avatarAct, openOverlaySuite } = require('./avatar-window.cjs');

let portal = {};
try {
  portal = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'projects.json'), 'utf8')).devportal || {};
} catch {
  // use default ports
}
const serverPort = Number(process.env.SOUL_SERVER_PORT || portal.backend_port || 8008);
const clientPort = Number(process.env.SOUL_CLIENT_PORT || portal.frontend_port || 5181);
const openPortal = () => shell.openExternal(`http://localhost:${clientPort}/#assistant`);

function parseSpawn(argv) {
  let x = null;
  let y = null;
  for (const arg of argv || []) {
    if (arg.startsWith('--spawn-x=')) {
      const v = Number(arg.slice(10));
      if (Number.isFinite(v)) x = v;
    } else if (arg.startsWith('--spawn-y=')) {
      const v = Number(arg.slice(10));
      if (Number.isFinite(v)) y = v;
    }
  }
  return x !== null && y !== null ? { x, y } : null;
}

const show = (spawn = parseSpawn(process.argv)) =>
  void openOverlaySuite({ getBackendPort: () => serverPort, clientPort, openPortal, spawn });

if (!app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', path.join(app.getPath('appData'), 'Soul DevPortal Robot'));
}
// Avoid Windows GPU shader disk-cache lock warnings when restarting or sharing userData
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', (_ev, argv) => {
    const sp = parseSpawn(argv);
    show(sp);
    avatarAct(sp ? 'emerge' : 'activate');
  });
  app.whenReady().then(() => show());
  app.on('window-all-closed', () => app.quit());
} else {
  app.quit();
}
