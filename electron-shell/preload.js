const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getConfig: () => ipcRenderer.invoke('duck-town:get-config'),
  getSettings: () => ipcRenderer.invoke('duck-town:get-settings'),
  saveSettings: (patch) => ipcRenderer.invoke('duck-town:save-settings', patch),
  onEyeCareReminder: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('duck-town:eye-care-reminder', handler);
    return () => ipcRenderer.removeListener('duck-town:eye-care-reminder', handler);
  },
});
