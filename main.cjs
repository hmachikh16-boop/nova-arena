const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { autoUpdater } = require('electron-updater');

const REPO_RAW = 'https://raw.githubusercontent.com/hmachikh16-boop/nova-arena/main/live-content/';
const LIVE_DIR = () => path.join(app.getPath('userData'), 'live-content');
let win;
let updateState = 'idle';

function sendUpdate(status, message = '') {
  updateState = status;
  if (win && !win.isDestroyed()) win.webContents.send('update-status', { status, message });
}
function sendContentUpdate(status, message = '') {
  if (win && !win.isDestroyed()) win.webContents.send('content-update-status', { status, message });
}
function compareVersions(a, b) {
  const aa = String(a || '0').split('.').map(Number), bb = String(b || '0').split('.').map(Number);
  for (let i = 0; i < Math.max(aa.length, bb.length); i++) {
    const d = (aa[i] || 0) - (bb[i] || 0);
    if (d) return d;
  }
  return 0;
}
async function readLiveContent() {
  try {
    const dir = LIVE_DIR();
    const pointer = JSON.parse(await fs.readFile(path.join(dir, 'current.json'), 'utf8'));
    return JSON.parse(await fs.readFile(path.join(dir, pointer.file), 'utf8'));
  } catch {
    return null;
  }
}
async function checkLiveContentUpdates() {
  sendContentUpdate('checking', 'جارٍ فحص تحديثات المحتوى...');
  try {
    const response = await fetch(REPO_RAW + 'manifest.json', { headers: { 'Cache-Control': 'no-cache' } });
    if (!response.ok) throw new Error('تعذر الوصول إلى ملف تحديثات المحتوى (' + response.status + ')');
    const manifest = await response.json();
    if (!manifest || !manifest.version || !manifest.file || !/^[a-f0-9]{64}$/i.test(manifest.sha256 || '')) {
      throw new Error('ملف تحديث المحتوى غير صالح.');
    }
    const current = await readLiveContent();
    if (current && compareVersions(manifest.version, current.version) <= 0) {
      sendContentUpdate('latest', 'محتوى اللعبة محدث (' + current.version + ').');
      return { ok: true, updated: false, version: current.version };
    }
    if (manifest.file !== 'content.json') throw new Error('اسم ملف المحتوى غير مسموح.');
    const fileResponse = await fetch(REPO_RAW + 'content.json', { headers: { 'Cache-Control': 'no-cache' } });
    if (!fileResponse.ok) throw new Error('تعذر تنزيل ملفات المحتوى (' + fileResponse.status + ')');
    const bytes = Buffer.from(await fileResponse.arrayBuffer());
    const digest = crypto.createHash('sha256').update(bytes).digest('hex');
    if (digest.toLowerCase() !== manifest.sha256.toLowerCase()) throw new Error('فشل التحقق من سلامة ملفات التحديث.');
    const content = JSON.parse(bytes.toString('utf8'));
    content.version = manifest.version;
    const dir = LIVE_DIR();
    await fs.mkdir(dir, { recursive: true });
    const file = 'content-' + String(manifest.version).replace(/[^0-9A-Za-z.-]/g, '') + '.json';
    await fs.writeFile(path.join(dir, file + '.tmp'), JSON.stringify(content), 'utf8');
    await fs.rename(path.join(dir, file + '.tmp'), path.join(dir, file));
    await fs.writeFile(path.join(dir, 'current.json.tmp'), JSON.stringify({ version: manifest.version, file }), 'utf8');
    await fs.rename(path.join(dir, 'current.json.tmp'), path.join(dir, 'current.json'));
    sendContentUpdate('downloaded', 'تم تحديث محتوى اللعبة إلى الإصدار ' + manifest.version + '. أعد فتح اللعبة أو تابع اللعب.');
    return { ok: true, updated: true, version: manifest.version };
  } catch (error) {
    const detail = error && error.message ? error.message : String(error);
    console.error('[Terra Verde live content]', detail);
    sendContentUpdate('error', 'تعذر تحديث المحتوى: ' + detail);
    return { ok: false, error: detail };
  }
}
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 940, minWidth: 1050, minHeight: 720,
    backgroundColor: '#17251d', title: 'Terra Verde — أرض الحياة',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('did-finish-load', () => sendUpdate(updateState));
}
app.whenReady().then(() => {
  createWindow();
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdate('checking', 'جارٍ البحث عن تحديثات البرنامج...'));
  autoUpdater.on('update-available', info => sendUpdate('available', 'يتوفر تحديث للبرنامج ' + info.version + '، جارٍ تنزيله...'));
  autoUpdater.on('update-not-available', () => sendUpdate('latest', 'برنامج اللعبة محدث إلى آخر إصدار.'));
  autoUpdater.on('download-progress', p => sendUpdate('downloading', 'تنزيل تحديث البرنامج: ' + Math.round(p.percent) + '%'));
  autoUpdater.on('update-downloaded', info => sendUpdate('downloaded', 'اكتمل تحديث البرنامج ' + info.version + ' — أعد تشغيل اللعبة لتثبيته.'));
  autoUpdater.on('error', err => {
    const detail = err && err.message ? err.message : String(err || 'Unknown updater error');
    console.error('[Terra Verde updater]', detail);
    sendUpdate('error', 'تحديث البرنامج: ' + detail);
  });
  setTimeout(() => {
    checkLiveContentUpdates();
    autoUpdater.checkForUpdates().catch(error => {
      console.error('[Terra Verde updater startup]', error);
      sendUpdate('error', 'تعذر فحص تحديث البرنامج: ' + (error.message || String(error)));
    });
  }, 4500);
});
ipcMain.handle('get-live-content', () => readLiveContent());
ipcMain.handle('check-for-updates', async () => {
  const contentResult = await checkLiveContentUpdates();
  try {
    sendUpdate('checking', 'جارٍ فحص تحديث البرنامج...');
    await autoUpdater.checkForUpdates();
    return { ok: true, content: contentResult };
  } catch (error) {
    const detail = error && error.message ? error.message : String(error || 'Unknown updater error');
    console.error('[Terra Verde updater check]', detail);
    sendUpdate('error', 'تعذر فحص تحديث البرنامج: ' + detail);
    return { ok: false, error: detail, content: contentResult };
  }
});
ipcMain.handle('install-update', () => autoUpdater.quitAndInstall());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
