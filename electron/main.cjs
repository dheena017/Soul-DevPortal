const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  clipboard,
  dialog,
  ipcMain,
  nativeTheme,
  screen,
  shell,
} = require('electron');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const BACKEND_HOST = '127.0.0.1';
const APP_ROOT = path.resolve(__dirname, '..');
// Same order as server/shared/config.py: environment first, then projects.json, then the defaults
const portalSpec = readJsonFile(path.join(APP_ROOT, 'projects.json')).devportal || {};
const DEV_BACKEND_PORT = Number(process.env.SOUL_SERVER_PORT || portalSpec.backend_port || 8008);
const DEV_VITE_PORT = Number(process.env.SOUL_CLIENT_PORT || portalSpec.frontend_port || 5181);
const REPOSITORY_URL = String(readJsonFile(path.join(APP_ROOT, 'package.json')).repository?.url || '')
  .replace(/^git\+/, '')
  .replace(/\.git$/, '');
const DESKTOP_CLIENT_PORT_START = 5281;
const DESKTOP_CLIENT_PORT_END = 5299;
const DESKTOP_BACKEND_PORT_START = 18008;
const DESKTOP_BACKEND_PORT_END = 18025;
const IS_SMOKE = process.argv.includes('--smoke');
// From a checkout the app is a window on the website itself: the same pages, backend and data as `npm run dev`, so a
// change to the website is a change here too. Only the installed .exe and the smoke test use the built copy in dist/.
const IS_DEV = !app.isPackaged && !IS_SMOKE;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

let mainWindow = null;
const panelWindows = new Map();
let tray = null;
let staticServer = null;
let spawnedBackend = null;
let spawnedVite = null;
let backendWatchdog = null;
let backendStartPromise = null;
let activeBackendPort = DESKTOP_BACKEND_PORT_START;
let activeClientPort = DESKTOP_CLIENT_PORT_START;
let activeDevVitePort = DEV_VITE_PORT;
let activeWorkspaceRoot = '';
let activeServerDir = '';
let isQuitting = false;
let smokeUserDataDir = null;

if (IS_SMOKE) {
  smokeUserDataDir = path.join(os.tmpdir(), `soul-devportal-smoke-${process.pid}`);
  try {
    fs.mkdirSync(smokeUserDataDir, { recursive: true });
    app.setPath('userData', smokeUserDataDir);
  } catch {
    smokeUserDataDir = null;
  }
}

function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    return {};
  }
}

const getSettingsPath = () => path.join(app.getPath('userData'), 'settings.json');

function isFullWorkspaceDir(dir) {
  try {
    return (
      Boolean(dir) &&
      fs.existsSync(path.join(dir, 'projects.json')) &&
      fs.existsSync(path.join(dir, 'Soul-DevPortal-Projects'))
    );
  } catch {
    return false;
  }
}

function isStandaloneWorkspaceDir(dir) {
  try {
    return (
      Boolean(dir) &&
      fs.existsSync(path.join(dir, 'projects.json')) &&
      fs.existsSync(path.join(dir, 'server', 'main.py')) &&
      fs.existsSync(path.join(dir, 'Soul-DevPortal-Packages'))
    );
  } catch {
    return false;
  }
}

function resolveWorkspaceRoot() {
  const envRoot = process.env.SOUL_WORKSPACE_ROOT;
  if (envRoot && (isFullWorkspaceDir(envRoot) || isStandaloneWorkspaceDir(envRoot))) {
    return path.resolve(envRoot);
  }

  // Folder picked from the menu on this computer; ignored once it is moved or deleted
  const savedRoot = readJsonFile(getSettingsPath()).workspaceRoot;
  if (app.isPackaged && savedRoot && (isFullWorkspaceDir(savedRoot) || isStandaloneWorkspaceDir(savedRoot))) {
    return path.resolve(savedRoot);
  }

  // Started from a checkout: that checkout is the workspace, even when no projects are cloned yet
  const devRoot = APP_ROOT;
  if (!app.isPackaged || isFullWorkspaceDir(devRoot)) {
    return devRoot;
  }

  const probeStarts = [
    process.env.PORTABLE_EXECUTABLE_DIR, // the portable .exe unpacks to a temp folder; this is where it really is
    path.dirname(app.getPath('exe')),
    process.cwd(),
  ].filter(Boolean);
  for (const startDir of probeStarts) {
    let cur = startDir;
    for (let i = 0; i < 6; i += 1) {
      if (isFullWorkspaceDir(cur)) return cur;
      const parent = path.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }

  // Check common user-relative checkout folders without hardcoding any username
  try {
    const homeDir = app.getPath('home');
    const commonRelatives = [
      'Soul-DevPortal',
      path.join('Projects', 'Soul-DevPortal'),
      path.join('Desktop', 'Soul-DevPortal'),
      path.join('Documents', 'Soul-DevPortal'),
      path.join('dev', 'Soul-DevPortal'),
      path.join('Code', 'Soul-DevPortal'),
    ];
    for (const rel of commonRelatives) {
      const candidate = path.join(homeDir, rel);
      if (isFullWorkspaceDir(candidate)) {
        return candidate;
      }
    }
  } catch {
    // Ignore home probe failures
  }

  // Standalone packaged app fallback: extraResources ships server/, Packages/, Docs/, and projects.json
  if (process.resourcesPath && isStandaloneWorkspaceDir(process.resourcesPath)) {
    return process.resourcesPath;
  }
  if (isStandaloneWorkspaceDir(devRoot)) {
    return devRoot;
  }
  return process.resourcesPath && fs.existsSync(path.join(process.resourcesPath, 'server', 'main.py'))
    ? process.resourcesPath
    : devRoot;
}

async function chooseWorkspaceFolder() {
  const picked = await dialog.showOpenDialog({
    title: 'Choose the Soul DevPortal workspace folder',
    defaultPath: activeWorkspaceRoot || app.getPath('home'),
    properties: ['openDirectory'],
  });
  const folder = picked.filePaths[0];
  if (picked.canceled || !folder) return;
  if (!isFullWorkspaceDir(folder) && !isStandaloneWorkspaceDir(folder)) {
    dialog.showErrorBox(
      'Not a Soul DevPortal workspace',
      `${folder}\n\nChoose the folder that contains projects.json and Soul-DevPortal-Projects.`
    );
    return;
  }
  try {
    const settings = { ...readJsonFile(getSettingsPath()), workspaceRoot: folder };
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf8');
  } catch (err) {
    dialog.showErrorBox('Could not save the workspace folder', err?.message || String(err));
    return;
  }
  app.relaunch(process.env.PORTABLE_EXECUTABLE_FILE ? { execPath: process.env.PORTABLE_EXECUTABLE_FILE } : undefined);
  isQuitting = true;
  app.quit();
}

function resolveServerDir(workspaceRoot) {
  const localServer = path.join(workspaceRoot, 'server');
  if (fs.existsSync(path.join(localServer, 'main.py'))) {
    return localServer;
  }
  if (process.resourcesPath) {
    const resServer = path.join(process.resourcesPath, 'server');
    if (fs.existsSync(path.join(resServer, 'main.py'))) {
      return resServer;
    }
  }
  return localServer;
}

function isDirWritable(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.write-test-${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function checkPortOpen(port, host = BACKEND_HOST, timeoutMs = 450) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

async function waitForPort(port, maxWaitMs = 15000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (await checkPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function findFreePortInRange(startPort, endPort, fallbackPort) {
  for (let candidate = startPort; candidate <= endPort; candidate += 1) {
    if (!(await checkPortOpen(candidate))) {
      return candidate;
    }
  }
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.listen(0, BACKEND_HOST, () => {
      const addr = probe.address();
      const port = addr && typeof addr === 'object' ? addr.port : fallbackPort;
      probe.close(() => resolve(port));
    });
    probe.on('error', () => resolve(fallbackPort));
  });
}

async function findFreeBackendPort() {
  return findFreePortInRange(DESKTOP_BACKEND_PORT_START, DESKTOP_BACKEND_PORT_END, 18030);
}

function checkBackendHttp(port, timeoutMs = 900) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: BACKEND_HOST,
        port,
        path: '/api/health',
        timeout: timeoutMs,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

async function waitForBackendHealth(port, maxWaitMs = 20000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline && !isQuitting) {
    if (await checkBackendHttp(port)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function collectWindowsPythonPaths(baseArgs, workspaceRoot) {
  const candidates = [];
  const venvCandidates = [
    path.join(workspaceRoot, '.venv', 'Scripts', 'python.exe'),
    path.join(workspaceRoot, 'venv', 'Scripts', 'python.exe'),
  ];
  for (const pyExe of venvCandidates) {
    if (fs.existsSync(pyExe)) {
      candidates.push([pyExe, baseArgs]);
    }
  }

  candidates.push(
    ['python', baseArgs],
    ['py', ['-3', ...baseArgs]],
    ['python3', baseArgs]
  );

  try {
    const localPrograms = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python');
    if (localPrograms && fs.existsSync(localPrograms)) {
      for (const entry of fs.readdirSync(localPrograms)) {
        const pyExe = path.join(localPrograms, entry, 'python.exe');
        if (fs.existsSync(pyExe)) {
          candidates.push([pyExe, baseArgs]);
        }
      }
    }
  } catch {
    // Ignore optional Python registry probe errors
  }
  return candidates;
}

function spawnPythonBackend(workspaceRoot, serverDir, targetPort) {
  const serverEntry = path.join(serverDir, 'main.py');
  if (!fs.existsSync(serverEntry)) {
    return null;
  }

  const candidateDataDir = path.join(serverDir, 'data');
  const dataDir = isDirWritable(candidateDataDir)
    ? candidateDataDir
    : path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  let packageJsonPath = path.join(workspaceRoot, 'package.json');
  if (!fs.existsSync(packageJsonPath)) {
    const fallbackPkgPath = path.join(dataDir, 'workspace-package.json');
    try {
      const bundledPkg = fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8');
      fs.writeFileSync(fallbackPkgPath, bundledPkg, 'utf8');
      packageJsonPath = fallbackPkgPath;
    } catch {
      // ignore if unreadable
    }
  }

  const env = {
    ...process.env,
    PYTHONUNBUFFERED: '1',
    SOUL_SERVER_PORT: String(targetPort),
    SOUL_WORKSPACE_ROOT: workspaceRoot,
    SOUL_DATA_DIR: dataDir,
    SOUL_PACKAGE_JSON: packageJsonPath,
  };

  const baseArgs = ['-u', serverEntry, '--port', String(targetPort), '--host', BACKEND_HOST];
  const candidates = process.platform === 'win32'
    ? collectWindowsPythonPaths(baseArgs, workspaceRoot)
    : [['python3', baseArgs], ['python', baseArgs]];

  let activeChild = null;
  const trySpawn = (index) => {
    if (index >= candidates.length || isQuitting) return null;
    const [cmd, args] = candidates[index];
    const startedAt = Date.now();
    const child = spawn(cmd, args, {
      cwd: workspaceRoot,
      env,
      windowsHide: true,
      // Drain stdio streams silently so full OS pipe buffers never block Uvicorn on Windows
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    if (child.stderr) {
      const logPath = path.join(app.getPath('userData'), 'backend.log');
      try {
        fs.writeFileSync(logPath, `[${new Date().toISOString()}] spawning ${cmd} ${args.join(' ')}\n`);
      } catch {
        // ignore log write errors
      }
      child.stderr.on('data', (chunk) => {
        try {
          fs.appendFileSync(logPath, chunk.toString('utf8'));
        } catch {
          // ignore
        }
      });
    }
    activeChild = child;
    spawnedBackend = child;
    let retried = false;

    const retryNext = () => {
      if (retried || isQuitting) return;
      retried = true;
      if (spawnedBackend === child) spawnedBackend = null;
      trySpawn(index + 1);
    };

    child.on('error', () => {
      retryNext();
    });
    child.on('exit', (code) => {
      if (spawnedBackend === child) spawnedBackend = null;
      if (code && Date.now() - startedAt < 2500) {
        retryNext();
      }
    });
    return child;
  };

  return trySpawn(0) || activeChild;
}

async function ensureBackend(workspaceRoot, serverDir) {
  if (IS_DEV && (await checkBackendHttp(DEV_BACKEND_PORT))) {
    activeBackendPort = DEV_BACKEND_PORT;
    return;
  }
  if (spawnedBackend && (await checkBackendHttp(activeBackendPort))) {
    return;
  }
  if (!backendStartPromise) {
    backendStartPromise = (async () => {
      try {
        activeBackendPort = IS_DEV ? DEV_BACKEND_PORT : await findFreeBackendPort();
        spawnedBackend = spawnPythonBackend(workspaceRoot, serverDir, activeBackendPort);
        if (spawnedBackend) {
          await waitForBackendHealth(activeBackendPort, 25000);
        }
      } finally {
        backendStartPromise = null;
      }
    })();
  }
  await backendStartPromise;
}

function spawnViteDevServer(workspaceRoot, targetPort = DEV_VITE_PORT) {
  const viteBin = path.join(workspaceRoot, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(viteBin)) {
    return null;
  }
  const child = spawn(
    process.execPath,
    [viteBin, '--port', String(targetPort), '--strictPort', '--host', BACKEND_HOST],
    {
      cwd: workspaceRoot,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', SOUL_SERVER_PORT: String(activeBackendPort) },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  // Drain stdout/stderr so full OS pipe buffers never stall Vite on Windows
  if (child.stdout) {
    child.stdout.on('data', () => {});
  }
  if (child.stderr) {
    const logPath = path.join(app.getPath('userData'), 'vite-dev.log');
    try {
      fs.writeFileSync(logPath, `[${new Date().toISOString()}] spawning vite on :${targetPort}\n`);
    } catch {
      // ignore log write errors
    }
    child.stderr.on('data', (chunk) => {
      try {
        fs.appendFileSync(logPath, chunk.toString('utf8'));
      } catch {
        // ignore
      }
    });
  }
  child.on('exit', () => {
    if (spawnedVite === child) spawnedVite = null;
  });
  return child;
}

function proxyApiRequest(req, res) {
  const targetPort = activeBackendPort;
  const proxyReq = http.request(
    {
      hostname: BACKEND_HOST,
      port: targetPort,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `${BACKEND_HOST}:${targetPort}`,
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ detail: `Soul FastAPI backend is starting on :${targetPort}` }));
    } else if (!res.writableEnded) {
      res.end();
    }
  });

  // In Node 20+, GET req emits 'close' after headers are read; only abort on premature client response close
  res.on('close', () => {
    if (!res.writableEnded && !proxyReq.destroyed) {
      proxyReq.destroy();
    }
  });

  if (req.method === 'GET' || req.method === 'HEAD') {
    proxyReq.end();
  } else {
    req.pipe(proxyReq);
  }
}

function startStaticAppServer(distDir) {
  return findFreePortInRange(DESKTOP_CLIENT_PORT_START, DESKTOP_CLIENT_PORT_END, 5300).then(
    (preferredPort) =>
      new Promise((resolve, reject) => {
        const resolvedDist = path.resolve(distDir);
        const server = http.createServer((req, res) => {
          if (!req.url) {
            res.writeHead(400);
            res.end();
            return;
          }

          if (req.url === '/api' || req.url.startsWith('/api/')) {
            proxyApiRequest(req, res);
            return;
          }

          let pathname = '/';
          try {
            pathname = decodeURIComponent(req.url.split('?')[0] || '/');
          } catch {
            pathname = '/';
          }
          if (pathname === '/') pathname = '/index.html';

          const targetPath = path.resolve(resolvedDist, `.${pathname}`);
          if (!targetPath.startsWith(resolvedDist)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
          }

          let fileToServe = targetPath;
          if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
            fileToServe = path.join(resolvedDist, 'index.html');
          }

          fs.readFile(fileToServe, (err, content) => {
            if (err) {
              res.writeHead(404);
              res.end('Not found');
              return;
            }
            const ext = path.extname(fileToServe).toLowerCase();
            const mime = MIME_TYPES[ext] || 'application/octet-stream';
            const isHashedAsset = pathname.startsWith('/assets/') && ext !== '.html';
            res.writeHead(200, {
              'Content-Type': mime,
              'Cache-Control': isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
            });
            res.end(content);
          });
        });

        // Node's 5-minute limit would cut off large Drive uploads
        server.requestTimeout = 0;

        server.on('upgrade', (req, socket, head) => {
          if (!req.url || !(req.url === '/api' || req.url.startsWith('/api/'))) {
            socket.destroy();
            return;
          }
          const targetPort = activeBackendPort;
          const upstream = net.connect(targetPort, BACKEND_HOST, () => {
            let rawReq = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
            for (const [key, val] of Object.entries(req.headers)) {
              if (val === undefined) continue;
              const headerVal =
                key.toLowerCase() === 'host'
                  ? `${BACKEND_HOST}:${targetPort}`
                  : Array.isArray(val)
                    ? val.join(', ')
                    : val;
              rawReq += `${key}: ${headerVal}\r\n`;
            }
            rawReq += '\r\n';
            upstream.write(rawReq);
            if (head && head.length) upstream.write(head);
            upstream.pipe(socket);
            socket.pipe(upstream);
          });
          upstream.on('error', () => socket.destroy());
          socket.on('error', () => upstream.destroy());
        });

        server.on('error', reject);
        server.listen(preferredPort, BACKEND_HOST, () => {
          const addr = server.address();
          if (addr && typeof addr === 'object') {
            activeClientPort = addr.port;
            resolve({ server, port: addr.port });
          } else {
            reject(new Error('Failed to bind local desktop app server'));
          }
        });
      })
  );
}

function getActiveAppBaseUrl() {
  return IS_DEV
    ? `http://${BACKEND_HOST}:${activeDevVitePort}/`
    : `http://${BACKEND_HOST}:${activeClientPort}/`;
}

function resolveWindowIcon() {
  const iconPng = path.join(__dirname, 'assets', 'icon.png');
  const iconIco = path.join(__dirname, 'assets', 'icon.ico');
  return process.platform === 'win32' && fs.existsSync(iconIco) ? iconIco : iconPng;
}

function isExternalSafeUrl(url) {
  return (
    typeof url === 'string' &&
    (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:'))
  );
}

function attachWindowOpenRouter(win) {
  const getInternalOrigin = () => `http://${BACKEND_HOST}:${IS_DEV ? activeDevVitePort : activeClientPort}`;

  win.webContents.setWindowOpenHandler(({ url }) => {
    const internalOrigin = getInternalOrigin();
    if (url.startsWith(internalOrigin)) {
      try {
        const parsed = new URL(url);
        const hash = (parsed.hash || '#changelog').replace(/^#/, '');
        const panelKey = parsed.searchParams.get('panel') || hash || 'panel';
        openPanelWindow({
          hash,
          panelKey,
          title: panelKey === 'changelog' ? 'Workspace Changelog · Soul DevPortal' : 'Soul DevPortal Panel',
        });
      } catch {
        // ignore malformed internal URL
      }
      return { action: 'deny' };
    }
    if (isExternalSafeUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const internalOrigin = getInternalOrigin();
    if (url.startsWith(internalOrigin) || url.startsWith('data:')) {
      return;
    }
    event.preventDefault();
    if (isExternalSafeUrl(url)) {
      shell.openExternal(url);
    }
  });
}

function openPanelWindow({ hash = 'changelog', title = 'Soul DevPortal Panel', panelKey } = {}) {
  const cleanHash = String(hash || 'changelog').replace(/^#/, '');
  const key = String(panelKey || cleanHash || 'changelog');
  const existing = panelWindows.get(key);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    return existing;
  }

  nativeTheme.themeSource = 'dark';
  const windowIcon = resolveWindowIcon();
  const panelWin = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 820,
    minHeight: 540,
    title: String(title || 'Soul DevPortal Panel'),
    backgroundColor: '#070708',
    autoHideMenuBar: true,
    show: false,
    icon: fs.existsSync(windowIcon) ? windowIcon : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  panelWindows.set(key, panelWin);
  panelWin.once('ready-to-show', () => {
    if (!panelWin.isDestroyed()) {
      panelWin.show();
      panelWin.focus();
    }
  });
  panelWin.on('closed', () => {
    panelWindows.delete(key);
  });

  attachWindowOpenRouter(panelWin);
  attachContextMenu(panelWin);
  const targetUrl = `${getActiveAppBaseUrl()}?panel=${encodeURIComponent(key)}#${cleanHash}`;
  void panelWin.loadURL(targetUrl);
  return panelWin;
}

function navigateWindow(hash) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send('soul:navigate', hash);
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  const defaults = { width: 1440, height: 920, isMaximized: false };
  if (IS_SMOKE) return defaults;
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const parsed = JSON.parse(raw);
    const width = Number.isFinite(parsed.width) && parsed.width >= 960 ? Math.round(parsed.width) : defaults.width;
    const height = Number.isFinite(parsed.height) && parsed.height >= 640 ? Math.round(parsed.height) : defaults.height;
    const isMaximized = Boolean(parsed.isMaximized);
    let x = Number.isFinite(parsed.x) ? Math.round(parsed.x) : undefined;
    let y = Number.isFinite(parsed.y) ? Math.round(parsed.y) : undefined;
    if (x !== undefined && y !== undefined) {
      const display = screen.getDisplayMatching({ x, y, width, height });
      const area = display?.workArea;
      if (area && (x + 120 > area.x + area.width || y + 80 > area.y + area.height || x + width - 120 < area.x || y + height - 80 < area.y)) {
        x = undefined;
        y = undefined;
      }
    }
    return { width, height, x, y, isMaximized };
  } catch {
    return defaults;
  }
}

function saveWindowState(win) {
  if (IS_SMOKE || !win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(
      getWindowStatePath(),
      JSON.stringify({
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        isMaximized,
      }),
      'utf8'
    );
  } catch {
    // ignore window state write errors
  }
}

function killChildTree(child) {
  if (!child || child.killed || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // ignore cleanup error
  }
}

function attachContextMenu(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.on('context-menu', (_event, params) => {
    const template = [];
    if (params.isEditable) {
      template.push(
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      );
    } else if (params.selectionText && params.selectionText.trim().length > 0) {
      template.push({ role: 'copy' });
    }
    if (template.length > 0) {
      template.push({ type: 'separator' });
    }
    template.push(
      {
        label: 'Back',
        enabled: win.webContents.canGoBack(),
        click: () => win.webContents.goBack(),
      },
      {
        label: 'Forward',
        enabled: win.webContents.canGoForward(),
        click: () => win.webContents.goForward(),
      },
      { role: 'reload' },
      { type: 'separator' },
      {
        label: 'Open Terminal Panel',
        click: () =>
          openPanelWindow({
            hash: 'terminal',
            title: 'Integrated Terminal · Soul DevPortal',
            panelKey: 'terminal',
          }),
      },
      {
        label: 'Open Changelog Panel',
        click: () =>
          openPanelWindow({
            hash: 'changelog',
            title: 'Workspace Changelog · Soul DevPortal',
            panelKey: 'changelog',
          }),
      },
      { type: 'separator' },
      { role: 'toggleDevTools', label: 'Inspect / Toggle DevTools' }
    );
    Menu.buildFromTemplate(template).popup({ window: win });
  });
}

function toggleAlwaysOnTop() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isAlwaysOnTop();
  mainWindow.setAlwaysOnTop(next);
  buildAppMenu();
  refreshTrayMenu();
  return next;
}

async function restartBackend() {
  const restarted = Boolean(spawnedBackend); // the one started by `npm run dev` is restarted there, with [r]
  if (spawnedBackend) {
    killChildTree(spawnedBackend);
    spawnedBackend = null;
  }
  if (activeWorkspaceRoot && activeServerDir) {
    await ensureBackend(activeWorkspaceRoot, activeServerDir);
  }
  return { restarted, port: activeBackendPort };
}

function openInVSCode(targetPath) {
  const resolved = targetPath && typeof targetPath === 'string' ? targetPath : activeWorkspaceRoot;
  if (!resolved) return false;
  try {
    const child = spawn('code', [resolved], {
      cwd: activeWorkspaceRoot || undefined,
      shell: true,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function showDesktopNotification({ title = 'Soul DevPortal', body = '', route } = {}) {
  try {
    if (!Notification.isSupported()) return false;
    const icon = resolveWindowIcon();
    const n = new Notification({
      title: String(title || 'Soul DevPortal'),
      body: String(body || ''),
      icon: fs.existsSync(icon) ? icon : undefined,
    });
    n.on('click', () => {
      if (route) {
        navigateWindow(String(route));
      } else if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.focus();
      }
    });
    n.show();
    return true;
  } catch {
    return false;
  }
}

function buildAppMenu() {
  const isPinned = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop());
  const template = [
    {
      label: 'Soul DevPortal',
      submenu: [
        { label: 'Developer Profile', accelerator: 'CmdOrCtrl+0', click: () => navigateWindow('profile') },
        { label: 'Overview Dashboard', accelerator: 'CmdOrCtrl+1', click: () => navigateWindow('overview') },
        { label: 'Projects & Applications', accelerator: 'CmdOrCtrl+2', click: () => navigateWindow('projects') },
        { label: 'Shared Packages', accelerator: 'CmdOrCtrl+3', click: () => navigateWindow('packages') },
        { label: 'Docs & Specifications', accelerator: 'CmdOrCtrl+4', click: () => navigateWindow('docs') },
        { label: 'Computer & Performance', accelerator: 'CmdOrCtrl+5', click: () => navigateWindow('computer') },
        { label: 'Developer Hub & GitHub Links', accelerator: 'CmdOrCtrl+6', click: () => navigateWindow('portal') },
        { label: 'Integrated Terminal', accelerator: 'CmdOrCtrl+`', click: () => navigateWindow('terminal') },
        { type: 'separator' },
        {
          label: 'Open Separate Panel',
          submenu: [
            {
              label: 'Workspace Changelog',
              click: () => openPanelWindow({ hash: 'changelog', title: 'Workspace Changelog · Soul DevPortal', panelKey: 'changelog' }),
            },
            {
              label: 'Integrated Terminal',
              click: () => openPanelWindow({ hash: 'terminal', title: 'Integrated Terminal · Soul DevPortal', panelKey: 'terminal' }),
            },
            {
              label: 'Notes & Journal',
              click: () => openPanelWindow({ hash: 'everyday/notes', title: 'Notes & Journal · Soul DevPortal', panelKey: 'notes' }),
            },
            {
              label: 'Focus Timer & Breathing',
              click: () => openPanelWindow({ hash: 'everyday/focus', title: 'Focus Timer · Soul DevPortal', panelKey: 'focus' }),
            },
            {
              label: 'Computer & Performance',
              click: () => openPanelWindow({ hash: 'computer', title: 'Computer Monitor · Soul DevPortal', panelKey: 'computer' }),
            },
          ],
        },
        { type: 'separator' },
        { label: 'Everyday Utilities', accelerator: 'CmdOrCtrl+7', click: () => navigateWindow('everyday') },
        { label: 'Everyday Utilities: Notes & Journal', accelerator: 'CmdOrCtrl+8', click: () => navigateWindow('everyday/notes') },
        { label: 'Everyday Utilities: Focus Timer & Breathing', accelerator: 'CmdOrCtrl+9', click: () => navigateWindow('everyday/focus') },
        { type: 'separator' },
        // Run from a checkout, the app always uses that checkout
        ...(app.isPackaged ? [{ label: 'Choose Workspace Folder…', click: () => void chooseWorkspaceFolder() }] : []),
        {
          label: 'Open Workspace in Explorer',
          click: () => activeWorkspaceRoot && shell.openPath(activeWorkspaceRoot),
        },
        {
          label: 'Open Workspace in VS Code',
          click: () => openInVSCode(activeWorkspaceRoot),
        },
        {
          label: 'Restart FastAPI Backend',
          click: () => void restartBackend(),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Quit Soul DevPortal' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        {
          label: 'Always on Top',
          type: 'checkbox',
          checked: isPinned,
          accelerator: 'CmdOrCtrl+Shift+P',
          click: () => toggleAlwaysOnTop(),
        },
        { type: 'separator' },
        {
          label: 'Navigate Back',
          accelerator: 'Alt+Left',
          click: () => mainWindow?.webContents.canGoBack() && mainWindow.webContents.goBack(),
        },
        {
          label: 'Navigate Forward',
          accelerator: 'Alt+Right',
          click: () => mainWindow?.webContents.canGoForward() && mainWindow.webContents.goForward(),
        },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Open GitHub Repository',
          visible: Boolean(REPOSITORY_URL),
          click: () => shell.openExternal(REPOSITORY_URL),
        },
        {
          label: 'Open FastAPI Swagger',
          click: () => shell.openExternal(`http://${BACKEND_HOST}:${activeBackendPort}/docs`),
        },
        {
          label: 'Open Backend Log File',
          click: () => {
            const logPath = path.join(app.getPath('userData'), 'backend.log');
            if (fs.existsSync(logPath)) {
              shell.openPath(logPath);
            } else {
              shell.openPath(app.getPath('userData'));
            }
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function refreshTrayMenu() {
  if (!tray) return;
  const isPinned = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop());
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Overview Dashboard', click: () => navigateWindow('overview') },
    { label: 'Projects & Ports', click: () => navigateWindow('projects') },
    { label: 'Shared Packages', click: () => navigateWindow('packages') },
    { label: 'Computer & Performance', click: () => navigateWindow('computer') },
    { label: 'Developer Hub & GitHub', click: () => navigateWindow('portal') },
    { label: 'Integrated Terminal', click: () => navigateWindow('terminal') },
    { type: 'separator' },
    {
      label: 'Everyday Utilities',
      submenu: [
        { label: 'Daily Overview', click: () => navigateWindow('everyday') },
        { label: 'Tasks & Planner', click: () => navigateWindow('everyday/tasks') },
        { label: 'Notes & Journal', click: () => navigateWindow('everyday/notes') },
        { label: 'Focus Timer & Breathing', click: () => navigateWindow('everyday/focus') },
      ],
    },
    {
      label: 'Open Panel Window',
      submenu: [
        {
          label: 'Workspace Changelog',
          click: () => openPanelWindow({ hash: 'changelog', title: 'Workspace Changelog · Soul DevPortal', panelKey: 'changelog' }),
        },
        {
          label: 'Integrated Terminal',
          click: () => openPanelWindow({ hash: 'terminal', title: 'Integrated Terminal · Soul DevPortal', panelKey: 'terminal' }),
        },
        {
          label: 'Notes & Journal',
          click: () => openPanelWindow({ hash: 'everyday/notes', title: 'Notes & Journal · Soul DevPortal', panelKey: 'notes' }),
        },
      ],
    },
    { type: 'separator' },
    {
      label: 'Always on Top',
      type: 'checkbox',
      checked: isPinned,
      click: () => toggleAlwaysOnTop(),
    },
    {
      label: 'Open Workspace in VS Code',
      click: () => openInVSCode(activeWorkspaceRoot),
    },
    {
      label: 'Restart FastAPI Backend',
      click: () => void restartBackend(),
    },
    {
      label: 'Open Backend Logs',
      click: () => {
        const logPath = path.join(app.getPath('userData'), 'backend.log');
        shell.openPath(fs.existsSync(logPath) ? logPath : app.getPath('userData'));
      },
    },
    { type: 'separator' },
    { label: 'Quit Soul DevPortal', click: () => { isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(contextMenu);
}

function createTray(iconPath) {
  if (!fs.existsSync(iconPath)) return;
  try {
    tray = new Tray(iconPath);
    tray.setToolTip('Soul DevPortal Desktop');
    refreshTrayMenu();
    tray.on('click', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
      }
    });
  } catch {
    // tray creation optional on headless/linux setups
  }
}

async function createMainWindow() {
  nativeTheme.themeSource = 'dark';
  const workspaceRoot = resolveWorkspaceRoot();
  const serverDir = resolveServerDir(workspaceRoot);
  activeWorkspaceRoot = workspaceRoot;
  activeServerDir = serverDir;
  const iconPng = path.join(__dirname, 'assets', 'icon.png');
  const iconIco = path.join(__dirname, 'assets', 'icon.ico');
  const windowIcon = process.platform === 'win32' && fs.existsSync(iconIco) ? iconIco : iconPng;

  buildAppMenu();

  const savedState = loadWindowState();
  mainWindow = new BrowserWindow({
    width: savedState.width,
    height: savedState.height,
    x: savedState.x,
    y: savedState.y,
    minWidth: 960,
    minHeight: 640,
    title: 'Soul Workspace Developer Portal',
    backgroundColor: '#070708',
    autoHideMenuBar: true,
    show: false,
    icon: fs.existsSync(windowIcon) ? windowIcon : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (savedState.isMaximized && !IS_SMOKE) {
    mainWindow.maximize();
  }

  let saveStateTimer = null;
  const scheduleSaveWindowState = () => {
    if (IS_SMOKE) return;
    if (saveStateTimer) clearTimeout(saveStateTimer);
    saveStateTimer = setTimeout(() => saveWindowState(mainWindow), 300);
  };
  mainWindow.on('resize', scheduleSaveWindowState);
  mainWindow.on('move', scheduleSaveWindowState);
  mainWindow.on('close', () => {
    if (saveStateTimer) clearTimeout(saveStateTimer);
    saveWindowState(mainWindow);
  });

  mainWindow.once('ready-to-show', () => {
    if (!IS_SMOKE && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  const revealFallback = setTimeout(() => {
    if (!IS_SMOKE && mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
    }
  }, 2200);

  mainWindow.on('closed', () => {
    clearTimeout(revealFallback);
    mainWindow = null;
  });

  attachWindowOpenRouter(mainWindow);
  attachContextMenu(mainWindow);

  // Show an immediate dark splash while booting the Desktop App's isolated FastAPI backend
  if (!IS_SMOKE && !IS_DEV) {
    const splashHtml = encodeURIComponent(
      `<!doctype html><html><body style="margin:0;background:#070708;color:#e4e4e7;font-family:system-ui,sans-serif;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;"><div style="width:42px;height:42px;border-radius:12px;background:#111116;border:1px solid rgba(56,189,248,0.35);display:flex;align-items:center;justify-content:center;font-weight:800;color:#38bdf8;">S</div><div style="font-size:14px;font-weight:700;letter-spacing:-0.01em;">Starting Soul DevPortal Desktop</div><div style="font-size:12px;color:#94a3b8;font-family:monospace;">Booting embedded UI &amp; FastAPI backend...</div></body></html>`
    );
    await mainWindow.loadURL(`data:text/html;charset=utf-8,${splashHtml}`);
    if (!mainWindow.isVisible()) mainWindow.show();
  }

  // Always start and await the desktop app's own FastAPI backend before mounting React
  await ensureBackend(workspaceRoot, serverDir);

  if (IS_DEV) {
    if (await checkPortOpen(DEV_VITE_PORT)) {
      activeDevVitePort = DEV_VITE_PORT;
    } else {
      activeDevVitePort = await findFreePortInRange(DEV_VITE_PORT, DEV_VITE_PORT + 20, DEV_VITE_PORT);
      spawnedVite = spawnViteDevServer(workspaceRoot, activeDevVitePort);
      await waitForPort(activeDevVitePort, 30000);
    }
    const devUrl = `http://${BACKEND_HOST}:${activeDevVitePort}/`;
    try {
      await mainWindow.loadURL(devUrl);
    } catch (err) {
      await new Promise((r) => setTimeout(r, 1200));
      try {
        await mainWindow.loadURL(devUrl);
      } catch (retryErr) {
        dialog.showErrorBox(
          'Soul DevPortal Dev Server Unreachable',
          `Could not connect to Vite dev server at ${devUrl}.\n\n${retryErr?.message || err?.message || 'Connection refused'}`
        );
      }
    }
  } else {
    const distDir = path.resolve(__dirname, '..', 'client', 'dist');
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
      dialog.showErrorBox(
        'Soul DevPortal Build Missing',
        'client/dist/index.html was not found. Run "npm run build" or "npm run desktop" first.'
      );
      app.quit();
      return;
    }
    const { server, port } = await startStaticAppServer(distDir);
    staticServer = server;
    await mainWindow.loadURL(`http://${BACKEND_HOST}:${port}/`);
  }

  if (IS_SMOKE) {
    let smokePassed = false;
    try {
      await new Promise((r) => setTimeout(r, 1500));
      const report = await mainWindow.webContents.executeJavaScript(`
        (async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const healthRes = await fetch('/api/health');
          const health = await healthRes.json();
          const imgs = Array.from(document.querySelectorAll('img')).map((img) => ({
            src: img.getAttribute('src'),
            complete: img.complete,
            naturalWidth: img.naturalWidth,
          }));
          window.location.hash = 'portal';
          let hasPortalHeading = false;
          for (let i = 0; i < 20; i += 1) {
            await wait(200);
            if (document.querySelector('main h1')?.textContent === 'Developer Hub') {
              hasPortalHeading = true;
              break;
            }
          }
          const helpBtn = document.querySelector('[aria-label="Open desktop app installer and keyboard shortcuts"]');
          if (helpBtn) helpBtn.click();
          const probeStart = performance.now();
          let desktopInfoStatus = 0;
          try {
            const infoRes = await fetch('/api/soul-dev-portal/desktop-info');
            desktopInfoStatus = infoRes.status;
          } catch {
            desktopInfoStatus = -1;
          }
          const desktopInfoMs = Math.round(performance.now() - probeStart);
          let hasShortcutsModal = false;
          let modalCanScroll = false;
          let hasDesktopActionBtn = false;
          for (let i = 0; i < 60; i += 1) {
            await wait(150);
            const modalText = document.body.innerText || '';
            if (modalText.includes('DESKTOP APPLICATION · STANDALONE')) {
              hasShortcutsModal = true;
              const scrollBox = document.getElementById('soul-shortcuts-scroll');
              if (scrollBox) {
                const overflowY = window.getComputedStyle(scrollBox).overflowY;
                scrollBox.scrollTop = 60;
                modalCanScroll = (overflowY === 'auto' || overflowY === 'scroll') &&
                  (scrollBox.scrollHeight <= scrollBox.clientHeight || scrollBox.scrollTop > 0);
              }
              if (modalText.includes('Checking release...') || modalText.includes('Checking setup...')) {
                continue;
              }
              hasDesktopActionBtn =
                modalText.includes('Download App (.exe)') ||
                /Download v[\\d.]+ \\(\\.exe\\)/.test(modalText) ||
                modalText.includes('Open Desktop App') ||
                modalText.includes('Desktop Shortcut') ||
                modalText.includes('Shortcut Ready');
              break;
            }
          }
          const doodleEl = document.querySelector('.portal-doodle-canvas') || document.querySelector('main.main');
          const hasDoodleBg = Boolean(
            doodleEl && window.getComputedStyle(doodleEl).backgroundImage.includes('soul-doodle-bg.svg')
          );
          const header = document.querySelector('header[role="banner"]');
          const helpRect = helpBtn ? helpBtn.getBoundingClientRect() : null;
          const headerFitsViewport = Boolean(
            header &&
            helpRect &&
            header.scrollWidth <= window.innerWidth + 1 &&
            helpRect.right <= window.innerWidth + 1
          );
          const statusBar = document.querySelector('footer[role="contentinfo"]');
          const statusRect = statusBar ? statusBar.getBoundingClientRect() : null;
          const hasStatusBar = Boolean(
            statusBar &&
            statusRect &&
            statusRect.height > 20 &&
            statusRect.bottom <= window.innerHeight + 1 &&
            /\\d{2}:\\d{2}:\\d{2}/.test(statusBar.innerText || '')
          );
          const closeModalBtn = document.querySelector('[aria-label="Close desktop app and shortcuts dialog"]');
          if (closeModalBtn) closeModalBtn.click();
          const checkRoute = async (hash, text) => {
            window.location.hash = hash;
            for (let i = 0; i < 20; i += 1) {
              await wait(100);
              if ((document.body.innerText || '').includes(text)) return true;
            }
            return false;
          };
          const hasTasksPage = await checkRoute('tasks', 'Add Task');
          let canAddTask = false;
          if (hasTasksPage) {
            const origTasksRes = await fetch('/api/workspace-tools/state/tasks').then((r) => r.json()).catch(() => null);
            // The form opens in a dialog, so press the page's own button first
            Array.from(document.querySelectorAll('main button')).find((b) => (b.innerText || '').trim().startsWith('Add Task'))?.click();
            await wait(300);
            const taskInput = document.querySelector('input[aria-label="New task title"]');
            if (taskInput?.form) {
              const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
              setter.call(taskInput, 'Smoke Verify Task');
              taskInput.dispatchEvent(new Event('input', { bubbles: true }));
              await wait(60);
              taskInput.form.requestSubmit();
              await wait(220);
              canAddTask = (document.body.innerText || '').includes('Smoke Verify Task');
              if (origTasksRes && origTasksRes.exists) {
                await fetch('/api/workspace-tools/state/tasks', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ data: origTasksRes.data }),
                });
              }
            }
          }
          const hasChangelogPage = await checkRoute('changelog', 'improvements & fixes');
          const hasNotesPage = await checkRoute('notes', 'Notes & Journal');
          const hasToolsPage = await checkRoute('tools', 'Everyday Utilities');
          let clockPopoverFitsViewport = false;
          const clockBtn = statusBar ? statusBar.querySelector('button[aria-label*="Current date and time"]') : null;
          if (clockBtn) {
            clockBtn.click();
            await wait(120);
            const pop = document.querySelector('[aria-label="Date, Time and Quick Utilities"]');
            if (pop) {
              const pRect = pop.getBoundingClientRect();
              clockPopoverFitsViewport = Boolean(
                pRect.height > 180 &&
                pRect.top >= 0 &&
                pRect.left >= 0 &&
                pRect.right <= window.innerWidth + 1 &&
                pRect.bottom <= window.innerHeight + 1
              );
            }
            clockBtn.click();
          }
          return {
            isDesktop: Boolean(window.soulDesktop && window.soulDesktop.isDesktop),
            overviewImagesCount: imgs.length,
            brokenImages: imgs.filter((i) => i.naturalWidth === 0),
            healthStatus: health.status,
            clientPort: Number(window.location.port || 0),
            backendPort: health.port,
            portalTitle: document.title,
            desktopInfoStatus,
            desktopInfoMs,
            hasPortalHeading,
            hasShortcutsModal,
            hasDesktopActionBtn,
            modalCanScroll,
            headerFitsViewport,
            hasStatusBar,
            clockPopoverFitsViewport,
            hasTasksPage,
            canAddTask,
            hasChangelogPage,
            hasNotesPage,
            hasToolsPage,
            hasDoodleBg,
          };
        })()
      `);
      console.log('ELECTRON_SMOKE_REPORT:', JSON.stringify(report));
      smokePassed = Boolean(
        report.isDesktop &&
        report.healthStatus === 'healthy' &&
        report.clientPort >= DESKTOP_CLIENT_PORT_START &&
        report.backendPort >= DESKTOP_BACKEND_PORT_START &&
        report.hasPortalHeading &&
        report.hasShortcutsModal &&
        report.hasDesktopActionBtn &&
        report.modalCanScroll &&
        report.headerFitsViewport &&
        report.hasStatusBar &&
        report.clockPopoverFitsViewport &&
        report.hasTasksPage &&
        report.canAddTask &&
        report.hasChangelogPage &&
        report.hasNotesPage &&
        report.hasToolsPage &&
        report.hasDoodleBg &&
        report.brokenImages.length === 0
      );
      if (smokePassed) {
        console.log('ELECTRON_SMOKE_OK');
      }
    } catch (err) {
      console.error('ELECTRON_SMOKE_FAILED:', err);
      smokePassed = false;
    } finally {
      isQuitting = true;
      killChildTree(spawnedBackend);
      spawnedBackend = null;
      killChildTree(spawnedVite);
      spawnedVite = null;
      if (staticServer) {
        try {
          staticServer.close();
        } catch {
          // ignore
        }
        staticServer = null;
      }
      if (smokeUserDataDir) {
        try {
          fs.rmSync(smokeUserDataDir, { recursive: true, force: true });
        } catch {
          // ignore
        }
      }
      app.exit(smokePassed ? 0 : 1);
    }
    return;
  }

  createTray(iconPng);

  if (!backendWatchdog) {
    backendWatchdog = setInterval(() => {
      if (isQuitting || IS_SMOKE) return;
      if (!IS_DEV && !spawnedBackend) {
        void ensureBackend(workspaceRoot, serverDir);
        return;
      }
      void checkBackendHttp(activeBackendPort).then((healthy) => {
        if (!healthy && !isQuitting && !spawnedBackend) {
          void ensureBackend(workspaceRoot, serverDir);
        }
      });
    }, 6000);
  }
}

const gotSingleInstanceLock = IS_SMOKE ? true : app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  ipcMain.on('soul:navigate', (_evt, hash) => {
    navigateWindow(hash);
  });

  ipcMain.handle('soul:open-external', (_evt, url) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
      return shell.openExternal(url);
    }
    return undefined;
  });

  ipcMain.handle('soul:open-panel', (_evt, payload) => {
    if (!payload || typeof payload !== 'object') return undefined;
    openPanelWindow({
      hash: payload.hash || 'changelog',
      title: payload.title || 'Workspace Changelog · Soul DevPortal',
      panelKey: payload.panelKey || 'changelog',
    });
    return true;
  });

  ipcMain.handle('soul:get-runtime-info', () => ({
    isDesktop: true,
    isDev: IS_DEV,
    backendPort: activeBackendPort,
    clientPort: IS_DEV ? activeDevVitePort : activeClientPort,
    workspaceRoot: activeWorkspaceRoot,
    alwaysOnTop: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop()),
    platform: process.platform,
    arch: process.arch,
    versions: {
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
    },
  }));

  ipcMain.handle('soul:toggle-always-on-top', () => toggleAlwaysOnTop());

  ipcMain.handle('soul:open-path', (_evt, targetPath) => {
    const resolved = typeof targetPath === 'string' && targetPath.trim() ? targetPath : activeWorkspaceRoot;
    if (!resolved || !fs.existsSync(resolved)) return false;
    try {
      const stat = fs.statSync(resolved);
      if (stat.isDirectory()) {
        void shell.openPath(resolved);
      } else {
        shell.showItemInFolder(resolved);
      }
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('soul:open-vscode', (_evt, targetPath) => openInVSCode(targetPath));

  ipcMain.handle('soul:restart-backend', async () => restartBackend());

  ipcMain.handle('soul:show-notification', (_evt, payload) =>
    showDesktopNotification(payload && typeof payload === 'object' ? payload : {})
  );

  ipcMain.handle('soul:copy-text', (_evt, text) => {
    if (typeof text !== 'string') return false;
    clipboard.writeText(text);
    return true;
  });

  ipcMain.handle('soul:window-action', (_evt, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (action === 'minimize') {
      mainWindow.minimize();
      return true;
    }
    if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
      return true;
    }
    if (action === 'devtools') {
      mainWindow.webContents.toggleDevTools();
      return true;
    }
    return false;
  });

  app.whenReady().then(() => {
    createMainWindow();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (backendWatchdog) {
      clearInterval(backendWatchdog);
      backendWatchdog = null;
    }
    for (const panelWin of panelWindows.values()) {
      if (panelWin && !panelWin.isDestroyed()) {
        panelWin.close();
      }
    }
    panelWindows.clear();
    killChildTree(spawnedBackend);
    killChildTree(spawnedVite);
    if (staticServer) {
      try {
        staticServer.close();
      } catch {
        // ignore
      }
      staticServer = null;
    }
    if (tray) {
      tray.destroy();
      tray = null;
    }
    if (smokeUserDataDir) {
      try {
        fs.rmSync(smokeUserDataDir, { recursive: true, force: true });
      } catch {
        // ignore smoke temp dir cleanup errors
      }
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' || isQuitting) {
      app.quit();
    }
  });
}
