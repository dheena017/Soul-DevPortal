/**
 * Thin Electron window host for Soul's unified React + TypeScript overlays.
 * All UI, styling, and interaction logic live in src/features/assistant/overlays/.
 * Each window loads the same React app with `?overlay=<mode>` (avatar, topbar, tools, glow).
 */
const { BrowserWindow, Menu, app, globalShortcut, ipcMain, net, powerMonitor, screen } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const netSock = require('node:net');
const path = require('node:path');
const BOT = { width: 120, height: 156 };

const AVATAR_W = 340;
const AVATAR_H = 340;
const TOPBAR_W = 720;
const TOPBAR_H = 360;
const AWAY_SECONDS = 300;
const TOPBAR_SHORTCUT = 'CommandOrControl+Shift+Space';
const DIST_DIR = path.join(__dirname, '..', 'client', 'dist');
const PRELOAD = path.join(__dirname, 'avatar-preload.cjs');

const ALLOWED_API_PATHS = new Set([
  '/assistant/live?robot=1',
  '/assistant/live/command',
  '/assistant/control',
  '/assistant/ask',
  '/assistant/search',
  '/assistant/web/read',
  '/assistant/internet',
  '/assistant/stop',
  '/assistant/brain',
  '/assistant/brain/job',
  '/assistant/brain/job/answer',
  '/assistant/brain/job/stop',
  '/assistant/brain/free-time',
  '/assistant/brain/autonomy',
  '/assistant/agent/reset',
  '/assistant/agent/act',
  '/assistant/agent/displays',
  '/assistant/agent/instant',
  '/assistant/agent/screenshot',
  '/assistant/agent/status',
  '/assistant/routines',
  '/assistant/audio/listen',
  '/assistant/audio/stop',
  '/assistant/audio/status',
  '/assistant/mcp/call',
  '/laptop/say',
]);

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

const wins = { avatar: null, topbar: null, tools: null, glow: null };
let options = {};
let baseUrlPromise = null;
let staticServer = null;
let ipcReady = false;
let worldTimer = null;
let display = null;
let robot = { x: 0, y: 0 };
let stayPut = false;
let emergedPending = false;
let glowEnabled = true;
let hideFromScreenshots = false;
let glowState = { stage: 'off', action: '' };
let toolsState = {
  visible: false,
  x: 0,
  y: 0,
  action: '',
  active_tool: '',
  source: '',
  clicking: false,
  button: 'left',
  scroll_dy: 0,
  typing: false,
  last_key: '',
  key_events: [],
  seq: 0,
  mouse_seq: 0,
  key_seq: 0,
  pinned: false,
  typed_text: '',
};

const positionFile = () => path.join(app.getPath('userData'), 'robot-position.json');
const alive = (w) => Boolean(w) && !w.isDestroyed();
const isSender = (key, event) => alive(wins[key]) && event.sender === wins[key].webContents;
const senderKey = (event) => Object.keys(wins).find((k) => isSender(k, event)) || null;

function loadPosition() {
  const area = screen.getPrimaryDisplay().workArea;
  const corner = { x: area.x + area.width - BOT.width - 24, y: area.y + area.height - BOT.height };
  try {
    const saved = JSON.parse(fs.readFileSync(positionFile(), 'utf8'));
    stayPut = saved.stayPut === true;
    return Number.isFinite(saved.x) && Number.isFinite(saved.y) ? { x: saved.x, y: saved.y } : corner;
  } catch {
    return corner;
  }
}

function savePosition() {
  fs.writeFile(positionFile(), JSON.stringify({ ...robot, stayPut }), () => {});
}

function isPortOpen(port, timeoutMs = 350) {
  return new Promise((resolve) => {
    const socket = new netSock.Socket();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch { /* ignore */ }
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, '127.0.0.1');
  });
}

function startDistServer() {
  return new Promise((resolve, reject) => {
    if (staticServer) {
      const addr = staticServer.address();
      if (addr && typeof addr === 'object') return resolve(`http://127.0.0.1:${addr.port}/`);
    }
    const resolvedDist = path.resolve(DIST_DIR);
    const server = http.createServer((req, res) => {
      let pathname = '/';
      try { pathname = decodeURIComponent((req.url || '/').split('?')[0] || '/'); } catch { pathname = '/'; }
      if (pathname === '/') pathname = '/index.html';
      const target = path.resolve(resolvedDist, `.${pathname}`);
      if (!target.startsWith(resolvedDist)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      const file = fs.existsSync(target) && !fs.statSync(target).isDirectory()
        ? target
        : path.join(resolvedDist, 'index.html');
      fs.readFile(file, (err, content) => {
        if (err) {
          res.writeHead(404);
          return res.end('Not found');
        }
        const ext = path.extname(file).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(content);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      staticServer = server;
      const addr = server.address();
      resolve(`http://127.0.0.1:${addr.port}/`);
    });
  });
}

async function resolveOverlayBaseUrl(clientPort) {
  if (!baseUrlPromise) {
    baseUrlPromise = (async () => {
      if (clientPort && (await isPortOpen(clientPort))) {
        return `http://127.0.0.1:${clientPort}/`;
      }
      return startDistServer();
    })().catch((err) => {
      baseUrlPromise = null;
      throw err;
    });
  }
  return baseUrlPromise;
}

function createOverlayWindow({ title, x, y, width, height, contentProtection = false }) {
  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    title,
    type: process.platform === 'win32' ? 'toolbar' : undefined,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setSkipTaskbar(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  if (contentProtection && hideFromScreenshots) win.setContentProtection(true);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  return win;
}

function sendWorld() {
  if (!alive(wins.avatar)) return;
  if (!display) display = screen.getPrimaryDisplay();
  wins.avatar.webContents.send('soul-avatar-world', {
    area: display.workArea,
    robot,
    cursor: screen.getCursorScreenPoint(),
    away: powerMonitor.getSystemIdleTime() >= AWAY_SECONDS,
    stayPut,
    emerged: emergedPending,
  });
  emergedPending = false;
}

function placeAvatar(x, y) {
  if (!alive(wins.avatar)) return;
  const next = screen.getDisplayNearestPoint({ x: Math.round(x + BOT.width / 2), y: Math.round(y + BOT.height / 2) });
  const changed = next.id !== display?.id;
  display = next;
  const area = display.workArea;
  robot = {
    x: Math.round(Math.min(Math.max(x, area.x), area.x + area.width - BOT.width)),
    y: Math.round(Math.min(Math.max(y, area.y), area.y + area.height - BOT.height)),
  };
  wins.avatar.setBounds({
    x: robot.x - Math.round((AVATAR_W - BOT.width) / 2),
    y: robot.y + BOT.height - AVATAR_H,
    width: AVATAR_W,
    height: AVATAR_H,
  });
  if (changed) sendWorld();
}

function placeTopbar() {
  if (!alive(wins.topbar)) return;
  const area = screen.getPrimaryDisplay().workArea;
  wins.topbar.setBounds({ x: area.x + Math.round((area.width - TOPBAR_W) / 2), y: area.y + 4, width: TOPBAR_W, height: TOPBAR_H });
}

function syncFullScreen(key) {
  if (!alive(wins[key])) return;
  wins[key].setBounds(screen.getPrimaryDisplay().bounds);
}

function pushGlow() {
  if (!alive(wins.glow)) return;
  wins.glow.webContents.send('soul-glow-state', {
    stage: glowState.stage,
    action: glowState.action,
    active: glowEnabled && glowState.stage !== 'off',
  });
}

function pushTools() {
  if (!alive(wins.tools)) return;
  wins.tools.webContents.send('soul-tools-state', toolsState);
}

function setScreenGlow(stageOrObj, action = '') {
  glowState = stageOrObj && typeof stageOrObj === 'object'
    ? { stage: String(stageOrObj.stage || 'off'), action: String(stageOrObj.action || '') }
    : { stage: String(stageOrObj || 'off'), action: String(action || '') };
  pushGlow();
}

function toggleScreenGlow(next) {
  glowEnabled = typeof next === 'boolean' ? next : !glowEnabled;
  pushGlow();
  return glowEnabled;
}

function setAvatarToolsState(next) {
  if (!next || typeof next !== 'object') {
    toolsState = {
      ...toolsState,
      visible: false,
      active_tool: '',
      source: '',
      clicking: false,
      scroll_dy: 0,
      typing: false,
      last_key: '',
      key_events: [],
    };
  } else {
    const cleanKeyEvents = Array.isArray(next.key_events)
      ? next.key_events
        .filter((ev) => ev && Number.isFinite(Number(ev.seq)) && typeof ev.key === 'string')
        .slice(-24)
        .map((ev) => ({ seq: Number(ev.seq), key: String(ev.key).slice(0, 32) }))
      : toolsState.key_events;
    toolsState = {
      visible: next.visible !== undefined ? Boolean(next.visible) : toolsState.visible,
      x: Number.isFinite(Number(next.x)) ? Number(next.x) : toolsState.x,
      y: Number.isFinite(Number(next.y)) ? Number(next.y) : toolsState.y,
      action: next.action !== undefined ? String(next.action || '') : toolsState.action,
      active_tool: next.active_tool !== undefined ? String(next.active_tool || '') : toolsState.active_tool,
      source: next.source !== undefined ? String(next.source || '') : toolsState.source,
      clicking: next.clicking !== undefined ? Boolean(next.clicking) : toolsState.clicking,
      button: next.button !== undefined ? String(next.button || 'left') : toolsState.button,
      scroll_dy: Number.isFinite(Number(next.scroll_dy)) ? Number(next.scroll_dy) : toolsState.scroll_dy,
      typing: next.typing !== undefined ? Boolean(next.typing) : toolsState.typing,
      last_key: next.last_key !== undefined ? String(next.last_key || '') : toolsState.last_key,
      key_events: next.key_events !== undefined ? cleanKeyEvents : toolsState.key_events,
      seq: Number.isFinite(Number(next.seq)) ? Number(next.seq) : toolsState.seq,
      mouse_seq: Number.isFinite(Number(next.mouse_seq)) ? Number(next.mouse_seq) : toolsState.mouse_seq,
      key_seq: Number.isFinite(Number(next.key_seq)) ? Number(next.key_seq) : toolsState.key_seq,
      pinned: next.pinned !== undefined ? Boolean(next.pinned) : toolsState.pinned,
      typed_text: next.typed_text !== undefined ? String(next.typed_text || '').slice(-64) : toolsState.typed_text,
    };
  }
  pushTools();
}

function avatarAct(name) {
  if (alive(wins.avatar)) wins.avatar.webContents.send('soul-avatar-act', String(name));
}

function focusTopbarWindow() {
  if (!alive(wins.topbar)) return false;
  placeTopbar();
  wins.topbar.setSkipTaskbar(true);
  wins.topbar.showInactive();
  wins.topbar.setFocusable(true);
  wins.topbar.focus();
  wins.topbar.setSkipTaskbar(true);
  wins.topbar.webContents.send('soul-topbar-focus-input');
  return true;
}

function toggleTopbarWindow() {
  if (!alive(wins.topbar)) return false;
  if (wins.topbar.isVisible()) {
    wins.topbar.hide();
    return false;
  }
  placeTopbar();
  wins.topbar.showInactive();
  return true;
}

async function callApi(apiPath, body, method) {
  if (!ALLOWED_API_PATHS.has(apiPath) && !apiPath.startsWith('/assistant/search?')) return { ok: false, error: 'Blocked endpoint.' };
  const verb = method || (body !== undefined ? 'POST' : 'GET');
  let res;
  try {
    res = await net.fetch(
      `http://127.0.0.1:${options.getBackendPort()}/api${apiPath}`,
      verb === 'GET'
        ? { method: 'GET' }
        : { method: verb, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }
    );
  } catch {
    return { ok: false, error: 'The portal is not running. Start it, then ask me again.' };
  }
  const data = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data };
  return { ok: false, error: typeof data?.detail === 'string' ? data.detail : `The portal answered ${res.status}.` };
}

function registerIpc() {
  ipcMain.on('soul-overlay-solid', (event, solid) => {
    const key = senderKey(event);
    if (key === 'avatar' || key === 'topbar') wins[key].setIgnoreMouseEvents(!solid, { forward: true });
  });
  ipcMain.on('soul-overlay-portal', (event) => {
    if (senderKey(event)) options.openPortal?.();
  });
  ipcMain.handle('soul-overlay-api', (event, apiPath, body, method) => {
    if (!senderKey(event)) throw new Error('Not allowed');
    return callApi(apiPath, body, method);
  });

  ipcMain.on('soul-avatar-ready', (event) => {
    if (!isSender('avatar', event)) return;
    placeAvatar(robot.x, robot.y);
    sendWorld();
    clearInterval(worldTimer);
    worldTimer = setInterval(sendWorld, 250);
  });
  ipcMain.on('soul-avatar-move-to', (event, x, y) => {
    if (isSender('avatar', event) && Number.isFinite(x) && Number.isFinite(y)) placeAvatar(x, y);
  });
  ipcMain.on('soul-avatar-drop', (event) => isSender('avatar', event) && savePosition());
  ipcMain.on('soul-avatar-flying', (event, flying) => {
    if (!isSender('avatar', event)) return;
    if (hideFromScreenshots) wins.avatar.setContentProtection(Boolean(flying));
    clearInterval(worldTimer);
    worldTimer = setInterval(sendWorld, flying ? 40 : 250);
  });
  ipcMain.on('soul-avatar-glow', (event, payload) => {
    if (senderKey(event)) setScreenGlow(payload);
  });
  ipcMain.on('soul-avatar-tools', (event, payload) => {
    const key = senderKey(event);
    if (key === 'avatar' || key === 'topbar') setAvatarToolsState(payload);
  });
  ipcMain.on('soul-avatar-focus-topbar', (event) => {
    if (isSender('avatar', event)) focusTopbarWindow();
  });
  ipcMain.on('soul-avatar-menu', (event) => {
    if (!isSender('avatar', event)) return;
    const action = (label, name) => ({ label, click: () => avatarAct(name) });
    const menu = Menu.buildFromTemplate([
      action('Start or stop the AI assistant', 'assistant'),
      { label: 'Open Soul DevPortal', click: () => options.openPortal?.() },
      { type: 'separator' },
      { label: 'Do something', submenu: [action('Walk', 'walk'), action('Run', 'run'), action('Jump', 'jump'), action('Flip', 'flip'), action('Climb the wall', 'climb'),
        action('Play ball', 'play'), action('Dance', 'dance'), action('Sit down', 'sit'), action('Meditate (Zen)', 'meditate'),
        action('Coffee break', 'coffee'), action('Wave', 'wave'), action('Thumbs up', 'thumbsup'), action('Stretch', 'stretch'), action('Look around', 'look')] },
      { label: 'Music & Physics', submenu: [
        action('Play / pause song', 'song-toggle'),
        action('Next song', 'song-next'),
        { type: 'separator' },
        action('Toggle gravity (Earth / Zero-G)', 'gravity'),
        action('Drop from top', 'drop'),
      ] },
      { label: 'Keyboard & Mouse', submenu: [
        action('Show / hide keyboard & mouse', 'tools-pin'),
        action('Demo AI typing', 'demo-type'),
        action('Demo AI mouse control', 'demo-mouse'),
      ] },
      { label: 'Give free time (5 minutes)', click: () => void callApi('/assistant/brain/free-time', {}).catch(() => {}) },
      action('Go to sleep', 'sleep'),
      action('Wake up', 'wake'),
      { label: 'Toggle top command bar', click: () => toggleTopbarWindow() },
      { label: 'Toggle screen border glow', click: () => toggleScreenGlow() },
      {
        label: 'Hide from screenshots',
        type: 'checkbox',
        checked: hideFromScreenshots,
        click: (item) => {
          hideFromScreenshots = Boolean(item.checked);
          for (const key of ['avatar', 'topbar', 'tools', 'glow']) {
            if (alive(wins[key])) wins[key].setContentProtection(hideFromScreenshots);
          }
        },
      },
      { label: 'Stay in place', type: 'checkbox', checked: stayPut, click: (item) => { stayPut = item.checked; savePosition(); sendWorld(); } },
      { type: 'separator' },
      { label: 'Return to website', click: () => { options.openPortal?.(); closeOverlaySuite(); } },
      { label: 'Close robot', click: () => closeOverlaySuite() },
    ]);
    wins.avatar.setSkipTaskbar(true);
    wins.avatar.setFocusable(true);
    wins.avatar.focus();
    wins.avatar.setSkipTaskbar(true);
    menu.popup({ window: wins.avatar, callback: () => {
      if (alive(wins.avatar)) {
        wins.avatar.setFocusable(false);
        wins.avatar.setSkipTaskbar(true);
      }
    } });
  });

  ipcMain.on('soul-topbar-focus', (event, focus) => {
    if (!isSender('topbar', event)) return;
    if (focus) {
      wins.topbar.setSkipTaskbar(true);
      wins.topbar.setFocusable(true);
      wins.topbar.focus();
      wins.topbar.setSkipTaskbar(true);
    } else {
      wins.topbar.blur();
      wins.topbar.setFocusable(false);
      wins.topbar.setSkipTaskbar(true);
    }
  });
  ipcMain.on('soul-topbar-wake-avatar', (event, kind) => {
    if (isSender('topbar', event)) avatarAct(kind || 'activate');
  });
}

function closeOverlaySuite() {
  clearInterval(worldTimer);
  try { globalShortcut.unregister(TOPBAR_SHORTCUT); } catch { /* ignore */ }
  for (const key of ['avatar', 'topbar', 'tools', 'glow']) {
    if (alive(wins[key])) wins[key].close();
    wins[key] = null;
  }
  if (staticServer) {
    try { staticServer.close(); } catch { /* ignore */ }
    staticServer = null;
    baseUrlPromise = null;
  }
}

async function openOverlaySuite(next) {
  options = next || {};
  if (!ipcReady) registerIpc();
  ipcReady = true;

  const baseUrl = await resolveOverlayBaseUrl(options.clientPort);
  const { bounds, workArea } = screen.getPrimaryDisplay();

  if (!alive(wins.glow)) {
    wins.glow = createOverlayWindow({ title: 'Soul screen glow', x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, contentProtection: true });
    wins.glow.setIgnoreMouseEvents(true);
    wins.glow.once('ready-to-show', () => { wins.glow?.showInactive(); pushGlow(); });
    wins.glow.on('closed', () => { wins.glow = null; });
    wins.glow.loadURL(`${baseUrl}?overlay=glow`);
  }

  if (!alive(wins.tools)) {
    wins.tools = createOverlayWindow({ title: 'Soul avatar tools', x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, contentProtection: true });
    wins.tools.setIgnoreMouseEvents(true);
    wins.tools.once('ready-to-show', () => { wins.tools?.showInactive(); pushTools(); });
    wins.tools.on('closed', () => { wins.tools = null; });
    wins.tools.loadURL(`${baseUrl}?overlay=tools`);
  }

  if (!alive(wins.topbar)) {
    wins.topbar = createOverlayWindow({
      title: 'Soul command bar',
      x: workArea.x + Math.round((workArea.width - TOPBAR_W) / 2),
      y: workArea.y + 4,
      width: TOPBAR_W,
      height: TOPBAR_H,
      contentProtection: true,
    });
    try { globalShortcut.register(TOPBAR_SHORTCUT, focusTopbarWindow); } catch { /* ignore */ }
    wins.topbar.once('ready-to-show', () => { placeTopbar(); wins.topbar?.showInactive(); });
    wins.topbar.on('closed', () => {
      try { globalShortcut.unregister(TOPBAR_SHORTCUT); } catch { /* ignore */ }
      wins.topbar = null;
    });
    wins.topbar.loadURL(`${baseUrl}?overlay=topbar`);
  }

  if (!alive(wins.avatar)) {
    if (options.spawn && Number.isFinite(options.spawn.x) && Number.isFinite(options.spawn.y)) {
      robot = { x: Math.round(options.spawn.x - BOT.width / 2), y: Math.round(options.spawn.y - BOT.height / 2) };
      emergedPending = true;
    } else {
      robot = loadPosition();
      emergedPending = false;
    }
    display = null;
    wins.avatar = createOverlayWindow({ title: 'Soul robot', x: robot.x, y: robot.y, width: AVATAR_W, height: AVATAR_H });
    const onScreens = () => {
      if (alive(wins.avatar)) { placeAvatar(robot.x, robot.y); sendWorld(); }
      placeTopbar();
      syncFullScreen('tools');
      syncFullScreen('glow');
    };
    screen.on('display-metrics-changed', onScreens);
    screen.on('display-removed', onScreens);
    wins.avatar.once('ready-to-show', () => wins.avatar?.showInactive());
    wins.avatar.on('closed', () => {
      clearInterval(worldTimer);
      screen.off('display-metrics-changed', onScreens);
      screen.off('display-removed', onScreens);
      wins.avatar = null;
      closeOverlaySuite();
    });
    wins.avatar.loadURL(`${baseUrl}?overlay=avatar`);
  } else {
    wins.avatar.showInactive();
  }
}

module.exports = {
  openOverlaySuite,
  closeOverlaySuite,
  avatarAct,
  focusTopbarWindow,
  toggleTopbarWindow,
  setScreenGlow,
  toggleScreenGlow,
  setAvatarToolsState,
};
