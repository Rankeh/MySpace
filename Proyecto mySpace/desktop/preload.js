/**
 * Puente seguro (contextBridge) para el Dock y la página de inicio de MySpace Desktop.
 * Expone `window.myspaceDesktop`, que js/core/env.js detecta como entorno "desktop".
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('myspaceDesktop', {
  /** Mismo formato de mensajes que el service worker de la extensión (myspace:open / myspace:window). */
  send: (message) => ipcRenderer.invoke('myspace:msg', message),
  onRuntime: (cb) => ipcRenderer.on('runtime', (_e, runtime) => cb(runtime)),
  onDock: (cb) => ipcRenderer.on('dock', (_e, command) => cb(command)),
  setIgnoreMouse: (ignore) => ipcRenderer.send('dock:ignore', !!ignore),
  syncPush: (doc) => ipcRenderer.invoke('sync:push', doc),
  onSync: (cb) => ipcRenderer.on('sync', (_e, payload) => cb(payload)),
});
