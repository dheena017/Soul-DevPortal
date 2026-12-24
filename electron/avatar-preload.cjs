const { contextBridge, ipcRenderer } = require('electron');

function listen(channel, callback) {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('soulOverlay', {
  // Avatar window
  ready: () => ipcRenderer.send('soul-avatar-ready'),
  moveTo: (x, y) => ipcRenderer.send('soul-avatar-move-to', x, y),
  drop: () => ipcRenderer.send('soul-avatar-drop'),
  flying: (value) => ipcRenderer.send('soul-avatar-flying', Boolean(value)),
  menu: () => ipcRenderer.send('soul-avatar-menu'),
  glow: (stage, action) => ipcRenderer.send('soul-avatar-glow', { stage, action }),
  tools: (state) => ipcRenderer.send('soul-avatar-tools', state),
  focusTopbar: () => ipcRenderer.send('soul-avatar-focus-topbar'),
  onWorld: (callback) => listen('soul-avatar-world', callback),
  onAct: (callback) => listen('soul-avatar-act', callback),

  // Topbar window
  focusInput: (value) => ipcRenderer.send('soul-topbar-focus', Boolean(value)),
  wakeAvatar: (kind) => ipcRenderer.send('soul-topbar-wake-avatar', kind || 'activate'),
  onFocusInput: (callback) => listen('soul-topbar-focus-input', callback),

  // Tools & glow overlays
  onTools: (callback) => listen('soul-tools-state', callback),
  onGlow: (callback) => listen('soul-glow-state', callback),

  // Shared
  solid: (value) => ipcRenderer.send('soul-overlay-solid', Boolean(value)),
  openPortal: () => ipcRenderer.send('soul-overlay-portal'),
  api: (apiPath, body, method) => ipcRenderer.invoke('soul-overlay-api', apiPath, body, method),
});
