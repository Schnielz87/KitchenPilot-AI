// Sichere Brücke zwischen Oberfläche und Windows-Funktionen (contextIsolation, kein Node im Renderer).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kitchenpilotDesktop', {
  platform: process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux',
  secretGet: (name) => ipcRenderer.invoke('secret:get', String(name)),
  secretSet: (name, value) => ipcRenderer.invoke('secret:set', String(name), value === null ? null : String(value)),
  secureAvailable: () => ipcRenderer.invoke('secret:available'),
  checkUpdate: (channel) => ipcRenderer.invoke('update:check', String(channel)),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateProgress: (cb) => { ipcRenderer.removeAllListeners('update:progress'); ipcRenderer.on('update:progress', (_e, pct) => cb(pct)); },
  saveFile: (name, data) => ipcRenderer.invoke('file:save', String(name), data),
  toggleFullscreen: () => ipcRenderer.send('window:fullscreen'),
  openChatWindow: () => ipcRenderer.send('window:chat'),
});
