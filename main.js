const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('path');

let mainWindow = null;
let taskbarWidgetWindow = null;
let tray = null;
let currentTimerData = null;

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
        }
    });
}

function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 850,
        minWidth: 700,
        minHeight: 550,
        title: "Muhammad's Stop Watch",
        icon: path.join(__dirname, 'icon.png'),
        backgroundColor: '#0b0f19',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            backgroundThrottling: false // Prevents timers and IPC from pausing when minimized
        }
    });

    mainWindow.loadFile('index.html');

    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            // Keep living in system tray whenever user clicks "X"
            event.preventDefault();
            mainWindow.hide();
        }
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

let widgetWatchdog = null;

function getTaskbarCoordinates() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { bounds, workArea } = primaryDisplay;
    const widgetWidth = 260;
    const widgetHeight = 40;

    let x, y;

    // Calculate taskbar position - Snapped to the LEFT of the taskbar
    if (bounds.height > workArea.height) {
        if (workArea.y === 0) {
            // Standard Windows 11 Taskbar at Bottom (Height is ~48px)
            // Position directly on the LEFT side of the taskbar
            x = 16;
            y = bounds.height - widgetHeight - 4;
        } else {
            // Taskbar at top
            x = 16;
            y = 4;
        }
    } else if (bounds.width > workArea.width) {
        if (workArea.x === 0) {
            // Taskbar on right
            x = bounds.width - widgetWidth - 4;
            y = bounds.height - widgetHeight - 120;
        } else {
            // Taskbar on left
            x = 4;
            y = bounds.height - widgetHeight - 120;
        }
    } else {
        // Fallback to bottom-left
        x = 16;
        y = bounds.height - widgetHeight - 4;
    }

    return { x: Math.round(x), y: Math.round(y), width: widgetWidth, height: widgetHeight };
}

function snapWidgetToTaskbar() {
    if (!taskbarWidgetWindow || taskbarWidgetWindow.isDestroyed()) return;
    const coords = getTaskbarCoordinates();
    taskbarWidgetWindow.setBounds({
        x: coords.x,
        y: coords.y,
        width: coords.width,
        height: coords.height
    });
    taskbarWidgetWindow.showInactive();
    taskbarWidgetWindow.setAlwaysOnTop(true, 'screen-saver', 1);
}

function createTaskbarWidget() {
    if (taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed()) {
        taskbarWidgetWindow.showInactive();
        snapWidgetToTaskbar();
        return;
    }

    const coords = getTaskbarCoordinates();

    taskbarWidgetWindow = new BrowserWindow({
        width: coords.width,
        height: coords.height,
        x: coords.x,
        y: coords.y,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        minimizable: false,
        type: 'toolbar', // Tells Windows OS this is a toolbar / utility widget so Show Desktop ignores it
        hasShadow: false,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            backgroundThrottling: false // Independent uninterrupted clock
        }
    });

    // Ensure it stays pinned above normal desktop windows and fullscreen apps
    taskbarWidgetWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    taskbarWidgetWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    taskbarWidgetWindow.loadFile('taskbar-widget.html');

    // Prevent Windows "Show Desktop" (Win+D) from hiding or minimizing the taskbar widget
    taskbarWidgetWindow.on('minimize', (event) => {
        event.preventDefault();
        taskbarWidgetWindow.restore();
        taskbarWidgetWindow.showInactive();
        taskbarWidgetWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    });

    taskbarWidgetWindow.on('hide', () => {
        if (!app.isQuitting && taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed()) {
            taskbarWidgetWindow.showInactive();
            taskbarWidgetWindow.setAlwaysOnTop(true, 'screen-saver', 1);
        }
    });

    taskbarWidgetWindow.webContents.once('did-finish-load', () => {
        if (currentTimerData) {
            taskbarWidgetWindow.webContents.send('widget-sync', currentTimerData);
        }
    });

    taskbarWidgetWindow.on('closed', () => {
        taskbarWidgetWindow = null;
    });

    // Active Watchdog: Continuously ensures widget stays restored and topmost after Alt+Tab / Fullscreen transitions
    if (!widgetWatchdog) {
        widgetWatchdog = setInterval(() => {
            if (taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed()) {
                if (taskbarWidgetWindow.isMinimized()) {
                    taskbarWidgetWindow.restore();
                }
                if (!taskbarWidgetWindow.isVisible()) {
                    taskbarWidgetWindow.showInactive();
                }
                taskbarWidgetWindow.setAlwaysOnTop(true, 'screen-saver', 1);
            }
        }, 400);
    }
}

function createTray() {
    const iconPath = path.join(__dirname, 'tray-icon.png');
    const trayIcon = nativeImage.createFromPath(iconPath);

    tray = new Tray(trayIcon);
    tray.setToolTip("Muhammad's Stop Watch");

    updateTrayMenu();

    tray.on('double-click', () => {
        if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
        } else {
            createMainWindow();
        }
    });
}

function updateTrayMenu() {
    if (!tray) return;

    const timerStatus = currentTimerData 
        ? `${currentTimerData.name || 'Timer'}: ${currentTimerData.formattedTime || '00:00.00'}`
        : 'No Active Timer';

    const isRunning = currentTimerData ? currentTimerData.isRunning : false;

    const contextMenu = Menu.buildFromTemplate([
        { label: `⏱ ${timerStatus}`, enabled: false },
        { type: 'separator' },
        { 
            label: isRunning ? '⏸ Pause Timer' : '▶ Start Timer',
            click: () => {
                if (mainWindow) {
                    mainWindow.webContents.send('taskbar-action', 'toggle', currentTimerData ? currentTimerData.id : null);
                }
            }
        },
        { 
            label: '🔄 Reset Timer',
            click: () => {
                if (mainWindow) {
                    mainWindow.webContents.send('taskbar-action', 'reset', currentTimerData ? currentTimerData.id : null);
                }
            }
        },
        { type: 'separator' },
        {
            label: '📌 Snap / Open Taskbar Widget',
            click: () => {
                if (taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed() && taskbarWidgetWindow.isVisible()) {
                    snapWidgetToTaskbar();
                } else {
                    createTaskbarWidget();
                }
            }
        },
        {
            label: '💻 Open Full Stopwatch App',
            click: () => {
                if (mainWindow) {
                    mainWindow.show();
                    mainWindow.focus();
                } else {
                    createMainWindow();
                }
            }
        },
        { type: 'separator' },
        {
            label: 'Exit',
            click: () => {
                app.isQuitting = true;
                app.quit();
            }
        }
    ]);

    tray.setContextMenu(contextMenu);
}

// IPC Events
ipcMain.on('show-taskbar-widget', (event, timerData) => {
    currentTimerData = timerData;
    createTaskbarWidget();
    if (taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed()) {
        taskbarWidgetWindow.webContents.send('widget-sync', currentTimerData);
    }
});

ipcMain.on('update-taskbar-widget', (event, timerData) => {
    currentTimerData = timerData;
    if (taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed()) {
        taskbarWidgetWindow.webContents.send('widget-sync', currentTimerData);
    }
    updateTrayMenu();
});

ipcMain.on('snap-to-taskbar', () => {
    snapWidgetToTaskbar();
});

ipcMain.on('close-taskbar-widget', () => {
    if (taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed()) {
        taskbarWidgetWindow.close();
    }
});

ipcMain.on('taskbar-widget-action', (event, { action, timerId }) => {
    if (action === 'restore') {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
        } else {
            createMainWindow();
        }
    } else if (action === 'close') {
        if (taskbarWidgetWindow && !taskbarWidgetWindow.isDestroyed()) {
            taskbarWidgetWindow.close();
        }
        if (mainWindow) {
            mainWindow.webContents.send('taskbar-action', 'closed-by-user', timerId);
        }
    } else {
        if (mainWindow) {
            mainWindow.webContents.send('taskbar-action', action, timerId);
        }
    }
});

ipcMain.on('update-tray', (event, status) => {
    if (status) {
        currentTimerData = status;
        updateTrayMenu();
    }
});

app.whenReady().then(() => {
    createMainWindow();
    createTray();

    screen.on('display-metrics-changed', () => {
        snapWidgetToTaskbar();
    });

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !taskbarWidgetWindow) {
        app.quit();
    }
});
