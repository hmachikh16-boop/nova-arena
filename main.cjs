const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { autoUpdater } = require('electron-updater');

const REPO_RAW = 'https://raw.githubusercontent.com/hmachikh16-boop/nova-arena/main/live-content/';
const LIVE_DIR = () => path.join(app.getPath('userData'), 'live-content');

const RUNTIME_RAW = 'https://raw.githubusercontent.com/hmachikh16-boop/nova-arena/main/live-updates/';
const RUNTIME_DIR = () => path.join(app.getPath('userData'), 'live-updates');

async function readRuntimeFiles() {
  const fallback = async () => ({
    version: 'embedded',
    game: await fs.readFile(path.join(__dirname, 'game.js'), 'utf8'),
    style: await fs.readFile(path.join(__dirname, 'style.css'), 'utf8')
  });
  try {
    const dir = RUNTIME_DIR();
    const pointer = JSON.parse(await fs.readFile(path.join(dir, 'current-runtime.json'), 'utf8'));
    if (!/^\d+\.\d+\.\d+$/.test(String(pointer.version || ''))) throw new Error('Invalid runtime pointer');
    const folder = path.join(dir, pointer.version);
    return {
      version: pointer.version,
      game: await fs.readFile(path.join(folder, 'game.js'), 'utf8'),
      style: await fs.readFile(path.join(folder, 'style.css'), 'utf8')
    };
  } catch {
    return fallback();
  }
}

async function readFarm3dRuntime() {
  try {
    const pointer = JSON.parse(await fs.readFile(path.join(RUNTIME_DIR(), 'current-runtime.json'), 'utf8'));
    if (!/^\d+\.\d+\.\d+$/.test(String(pointer.version || ''))) return null;
    const folder = path.join(RUNTIME_DIR(), pointer.version);
    const [js, css] = await Promise.all([
      fs.readFile(path.join(folder, 'farm3d.bundle.js'), 'utf8'),
      fs.readFile(path.join(folder, 'farm3d.css'), 'utf8')
    ]);
    return { version: pointer.version, js, css };
  } catch {
    return null;
  }
}

function sendRuntimeUpdate(status, message = '') {
  if (win && !win.isDestroyed()) win.webContents.send('runtime-update-status', { status, message });
}

let runtimeUpdateCheck = null;
function checkRuntimeUpdates(force = false) {
  if (runtimeUpdateCheck) return runtimeUpdateCheck;
  runtimeUpdateCheck = performRuntimeUpdateCheck(force).finally(() => { runtimeUpdateCheck = null; });
  return runtimeUpdateCheck;
}

async function performRuntimeUpdateCheck(force = false) {
  sendRuntimeUpdate('checking', 'جارٍ فحص تحديثات اللعبة والميزات...');
  try {
    const response = await fetch(RUNTIME_RAW + 'manifest.json?check=' + Date.now(), { headers: { 'Cache-Control': 'no-cache' } });
    if (!response.ok) throw new Error('تعذر الوصول إلى بيان تحديثات الميزات (' + response.status + ')');
    const manifest = await response.json();
    if (!manifest || !/^\d+\.\d+\.\d+$/.test(String(manifest.version || '')) || !manifest.files) {
      throw new Error('بيان تحديثات الميزات غير صالح.');
    }
    const required = ['game.js', 'style.css'];
    const farm3dFiles = ['farm3d.bundle.js', 'farm3d.css'];
    const hasFarm3dRuntime = farm3dFiles.some(name => manifest.files[name] != null);
    const filesToDownload = hasFarm3dRuntime ? required.concat(farm3dFiles) : required;
    for (const name of filesToDownload) {
      const item = manifest.files[name];
      if (!item || item.file !== name || !/^[a-f0-9]{64}$/i.test(item.sha256 || '')) {
        throw new Error('بيانات الملف ' + name + ' غير صالحة.');
      }
    }
    let current = null;
    try { current = JSON.parse(await fs.readFile(path.join(RUNTIME_DIR(), 'current-runtime.json'), 'utf8')); } catch {}
    if (current && compareVersions(manifest.version, current.version) < 0) {
      throw new Error('الإصدار المحلي أحدث من البيان المنشور؛ لم يتم التراجع عن التحديث.');
    }
    let repair = false;
    if (current && current.version === manifest.version) {
      const folder = path.join(RUNTIME_DIR(), manifest.version);
      for (const name of filesToDownload) {
        try {
          const bytes = await fs.readFile(path.join(folder, name));
          if (crypto.createHash('sha256').update(bytes).digest('hex') !== manifest.files[name].sha256.toLowerCase()) { repair = true; break; }
        } catch { repair = true; break; }
      }
      if (!repair && !force) {
        sendRuntimeUpdate('latest', 'ميزات اللعبة محدثة وتم التحقق من سلامة الملفات (' + current.version + ').');
        return { ok: true, updated: false, version: current.version };
      }
      sendRuntimeUpdate('checking', 'اكتُشف ملف تحديث ناقص أو تالف؛ جارٍ إصلاحه...');
    }
    const root = RUNTIME_DIR();
    let previousManifest = null;
    try { previousManifest = JSON.parse(await fs.readFile(path.join(root, 'current-manifest.json'), 'utf8')); } catch {}
    const previousVersion = current && /^\d+\.\d+\.\d+$/.test(String(current.version || '')) ? current.version : null;
    const previousFolder = previousVersion ? path.join(root, previousVersion) : null;
    const folder = path.join(root, manifest.version);
    await fs.mkdir(folder, { recursive: true });

    // Download changed files concurrently; reuse verified unchanged files from the last runtime.
    let completed = 0;
    const total = filesToDownload.length;
    const downloaded = {};
    await Promise.all(filesToDownload.map(async name => {
      const expectedHash = manifest.files[name].sha256.toLowerCase();
      let bytes = null;
      if (!force && previousManifest && previousManifest.files && previousManifest.files[name] &&
          String(previousManifest.files[name].sha256 || '').toLowerCase() === expectedHash && previousFolder) {
        try {
          const cached = await fs.readFile(path.join(previousFolder, name));
          const cachedHash = crypto.createHash('sha256').update(cached).digest('hex');
          if (cachedHash.toLowerCase() === expectedHash) bytes = cached;
        } catch {}
      }
      if (!bytes) {
        const fileResponse = await fetch(RUNTIME_RAW + name + '?v=' + encodeURIComponent(manifest.version), {
          headers: { 'Cache-Control': 'no-cache' }
        });
        if (!fileResponse.ok) throw new Error('تعذر تنزيل ' + name + ' (' + fileResponse.status + ')');
        bytes = Buffer.from(await fileResponse.arrayBuffer());
      }
      const digest = crypto.createHash('sha256').update(bytes).digest('hex');
      if (digest.toLowerCase() !== expectedHash) throw new Error('فشل التحقق من سلامة الملف ' + name + '.');
      downloaded[name] = bytes;
      completed++;
      sendRuntimeUpdate('downloading', 'تنزيل التحديث ' + manifest.version + ': ' + completed + '/' + total + ' ملفات');
    }));

    await Promise.all(filesToDownload.map(async name => {
      const temp = path.join(folder, name + '.tmp');
      await fs.writeFile(temp, downloaded[name]);
      await fs.rename(temp, path.join(folder, name));
    }));
    const manifestTemp = path.join(root, 'current-manifest.json.tmp');
    await fs.writeFile(manifestTemp, JSON.stringify(manifest), 'utf8');
    await fs.rename(manifestTemp, path.join(root, 'current-manifest.json'));
    const pointerTemp = path.join(root, 'current-runtime.json.tmp');
    await fs.writeFile(pointerTemp, JSON.stringify({ version: manifest.version }), 'utf8');
    await fs.rename(pointerTemp, path.join(root, 'current-runtime.json'));
    sendRuntimeUpdate('downloaded', 'تم تنزيل تحسينات المزرعة والتحقق من سلامتها (' + manifest.version + '). ستُفعّل تلقائيًا عند فتح اللعبة القادم؛ لن تحتاج إلى إعادة تحميلها يدويًا.');
    return { ok: true, updated: true, repaired: repair, version: manifest.version };
  } catch (error) {
    const detail = error && error.message ? error.message : String(error);
    console.error('[Terra Verde runtime updater]', detail);
    sendRuntimeUpdate('error', 'تعذر تحديث ميزات اللعبة: ' + detail);
    return { ok: false, error: detail };
  }
}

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
    checkRuntimeUpdates();
    autoUpdater.checkForUpdates().catch(error => {
      console.error('[Terra Verde updater startup]', error);
      sendUpdate('error', 'تعذر فحص تحديث البرنامج: ' + (error.message || String(error)));
    });
  }, 4500);
});
ipcMain.handle('get-live-content', () => readLiveContent());
ipcMain.handle('get-runtime-files', () => readRuntimeFiles());
ipcMain.handle('get-farm3d-runtime', () => readFarm3dRuntime());
ipcMain.handle('check-for-updates', async () => {
  const [contentResult, runtimeResult] = await Promise.all([checkLiveContentUpdates(), checkRuntimeUpdates(true)]);
  try {
    sendUpdate('checking', 'جارٍ فحص تحديث البرنامج...');
    await autoUpdater.checkForUpdates();
    return { ok: true, content: contentResult, runtime: runtimeResult };
  } catch (error) {
    const detail = error && error.message ? error.message : String(error || 'Unknown updater error');
    console.error('[Terra Verde updater check]', detail);
    sendUpdate('error', 'تعذر فحص تحديث البرنامج: ' + detail);
    return { ok: false, error: detail, content: contentResult, runtime: runtimeResult };
  }
});
ipcMain.handle('install-update', () => autoUpdater.quitAndInstall());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
