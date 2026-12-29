const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('terraDesktop', {
  checkUpdates: () => ipcRenderer.invoke('check-for-updates'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  getLiveContent: () => ipcRenderer.invoke('get-live-content'),
  getRuntimeFiles: () => ipcRenderer.invoke('get-runtime-files'),
  getFarm3dRuntime: () => ipcRenderer.invoke('get-farm3d-runtime'),
  onRuntimeUpdateStatus: callback => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('runtime-update-status', listener);
    return () => ipcRenderer.removeListener('runtime-update-status', listener);
  },
  onUpdateStatus: callback => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('update-status', listener);
    return () => ipcRenderer.removeListener('update-status', listener);
  },
  onContentUpdateStatus: callback => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('content-update-status', listener);
    return () => ipcRenderer.removeListener('content-update-status', listener);
  }
});
