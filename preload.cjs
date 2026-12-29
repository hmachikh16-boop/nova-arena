const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('terraDesktop', {
  checkUpdates: () => ipcRenderer.invoke('check-for-updates'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  getLiveContent: () => ipcRenderer.invoke('get-live-content'),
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
