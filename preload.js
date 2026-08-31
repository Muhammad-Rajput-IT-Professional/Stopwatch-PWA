const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nativeApp', {
    isNative: true,
    showTaskbarWidget: (timerData) => ipcRenderer.send('show-taskbar-widget', timerData),
    updateTaskbarWidget: (timerData) => ipcRenderer.send('update-taskbar-widget', timerData),
    closeTaskbarWidget: () => ipcRenderer.send('close-taskbar-widget'),
    updateTray: (status) => ipcRenderer.send('update-tray', status),
    onTaskbarAction: (callback) => {
        ipcRenderer.on('taskbar-action', (event, action, data) => callback(action, data));
    }
});
