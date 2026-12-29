const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

let win;
let updateState = 'idle';

function sendUpdate(status, message = '') {
  updateState = status;
  if (win && !win.isDestroyed()) win.webContents.send('update-status', { status, message });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 1050,
    minHeight: 720,
    backgroundColor: '#17251d',
    title: 'Terra Verde — أرض الحياة',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('did-finish-load', () => sendUpdate(updateState));
}

app.whenReady().then(() => {
  createWindow();

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdate('checking', 'جارٍ البحث عن تحديثات...'));
  autoUpdater.on('update-available', info => sendUpdate('available', 'يتوفر تحديث جديد ' + info.version + '، جارٍ تنزيله...'));
  autoUpdater.on('update-not-available', () => sendUpdate('latest', 'اللعبة محدثة إلى آخر إصدار.'));
  autoUpdater.on('download-progress', p => sendUpdate('downloading', 'تنزيل التحديث: ' + Math.round(p.percent) + '%'));
  autoUpdater.on('update-downloaded', info => sendUpdate('downloaded', 'اكتمل التحديث ' + info.version + ' — أعد تشغيل اللعبة لتثبيته.'));
  autoUpdater.on('error', err => {
    const detail = err && err.message ? err.message : String(err || 'Unknown updater error');
    console.error('[Terra Verde updater]', detail);
    sendUpdate('error', 'فشل التحديث: ' + detail);
  });
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => sendUpdate('error', 'تعذر الاتصال بمستودع التحديثات.')), 4500);
});

ipcMain.handle('check-for-updates', async () => {
  try {
    sendUpdate('checking', 'جارٍ فحص المستودع...');
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (error) {
    const detail = error && error.message ? error.message : String(error || 'Unknown updater error');
    console.error('[Terra Verde updater check]', detail);
    sendUpdate('error', 'فشل فحص التحديث: ' + detail);
    return { ok: false, error: detail };
  }
});
ipcMain.handle('install-update', () => autoUpdater.quitAndInstall());

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });