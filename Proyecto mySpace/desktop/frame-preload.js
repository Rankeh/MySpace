/**
 * Puente de la barra de título de las ventanas flotantes (WhatsApp, Spotify…).
 * Solo carga en la barra de MySpace, nunca en el sitio de la app.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('myspaceFrame', {
  action: (name) => ipcRenderer.send('frame:action', name),
  onState: (cb) => ipcRenderer.on('frame:state', (_e, state) => cb(state)),
  onTitle: (cb) => ipcRenderer.on('frame:title', (_e, title) => cb(title)),
});
