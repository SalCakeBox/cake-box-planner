// Bridges the planner page to the computer safely (the page itself has no direct system access).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cbStorage', {
  getItem: (k) => ipcRenderer.sendSync('st:get', String(k)),
  setItem: (k, v) => { if (!ipcRenderer.sendSync('st:set', String(k), String(v))) throw new Error('Could not write to disk'); },
  removeItem: (k) => ipcRenderer.sendSync('st:remove', String(k)),
  keys: () => ipcRenderer.sendSync('st:keys')
});

contextBridge.exposeInMainWorld('cbDesktop', {
  version: ipcRenderer.sendSync('app:version'),
  platform: process.platform,
  save: (name, bytes) => ipcRenderer.invoke('file:save', name, bytes),
  ai: (payload) => ipcRenderer.invoke('ai:run', payload),
  hasKey: () => ipcRenderer.invoke('ai:hasKey'),
  setKey: (k) => ipcRenderer.invoke('ai:setKey', k),
  onOpenKey: (cb) => ipcRenderer.on('open-key', () => cb()),
  onUpdate: (cb) => ipcRenderer.on('upd', (_e, d) => cb(d)),
  updCheck: () => ipcRenderer.invoke('upd:check'),
  updDownload: () => ipcRenderer.invoke('upd:download'),
  updInstall: () => ipcRenderer.invoke('upd:install')
});
