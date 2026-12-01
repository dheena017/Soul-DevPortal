const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('soulDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  navigate: (hash) => {
    if (typeof hash === 'string') {
      ipcRenderer.send('soul:navigate', hash);
    }
  },
  onNavigate: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, hash) => {
      if (typeof hash === 'string') callback(hash);
    };
    ipcRenderer.on('soul:navigate', listener);
    return () => ipcRenderer.removeListener('soul:navigate', listener);
  },
  openExternal: (url) => ipcRenderer.invoke('soul:open-external', url),
  openPanel: (hash, title, panelKey) =>
    ipcRenderer.invoke('soul:open-panel', { hash, title, panelKey }),
  getRuntimeInfo: () => ipcRenderer.invoke('soul:get-runtime-info'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('soul:toggle-always-on-top'),
  openPath: (targetPath) => ipcRenderer.invoke('soul:open-path', targetPath),
  openInVSCode: (targetPath) => ipcRenderer.invoke('soul:open-vscode', targetPath),
  restartBackend: () => ipcRenderer.invoke('soul:restart-backend'),
  showNotification: (payload) => ipcRenderer.invoke('soul:show-notification', payload),
  copyText: (text) => ipcRenderer.invoke('soul:copy-text', text),
  windowAction: (action) => ipcRenderer.invoke('soul:window-action', action),
});
