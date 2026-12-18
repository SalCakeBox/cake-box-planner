// Cake Box Planner – desktop app (Electron).
// IMPORTANT: never change app.setName(...) or the appId in package.json. The user's saved data lives in a
// folder named after the app, so changing it would make an update look like a brand-new install.
const { app, BrowserWindow, Menu, ipcMain, dialog, shell, session, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('Cake Box Planner');
const RELEASES_URL = (() => {
  try { const p = require('./package.json').build.publish[0]; return `https://github.com/${p.owner}/${p.repo}/releases/latest`; }
  catch (e) { return null; }
})();

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;
const userData = () => app.getPath('userData');
const storeDir = () => path.join(userData(), 'storage');
const keyFile = () => path.join(userData(), 'ai-key.bin');

/* ───────────── Safe local storage (all notes, images, documents, voice notes live here) ───────────── */
const kf = (k) => path.join(storeDir(), encodeURIComponent(k) + '.json');

ipcMain.on('app:version', (e) => { e.returnValue = app.getVersion(); });
ipcMain.on('st:get', (e, k) => {
  try { e.returnValue = fs.readFileSync(kf(k), 'utf8'); }
  catch (x) {
    try { e.returnValue = fs.readFileSync(kf(k) + '.bak', 'utf8'); } catch (y) { e.returnValue = null; }
  }
});
ipcMain.on('st:set', (e, k, v) => {
  try {
    const f = kf(k), tmp = f + '.tmp';
    fs.writeFileSync(tmp, v, 'utf8');
    if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');   // always keep the previous copy
    fs.renameSync(tmp, f);                                   // atomic swap – never a half-written file
    e.returnValue = true;
  } catch (x) { e.returnValue = false; }
});
ipcMain.on('st:remove', (e, k) => {
  try { fs.rmSync(kf(k), { force: true }); fs.rmSync(kf(k) + '.bak', { force: true }); e.returnValue = true; } catch (x) { e.returnValue = false; }
});
ipcMain.on('st:keys', (e) => {
  try {
    e.returnValue = fs.readdirSync(storeDir()).filter((n) => n.endsWith('.json')).map((n) => decodeURIComponent(n.slice(0, -5)));
  } catch (x) { e.returnValue = []; }
});

// Before the first launch of a NEW version, copy everything to a backup folder (last 5 are kept) and
// run any data migrations. Data is never deleted or reset by an update.
function prepareData() {
  fs.mkdirSync(storeDir(), { recursive: true });
  const metaFile = path.join(userData(), 'meta.json');
  let meta = { schema: 1, lastVersion: null };
  try { meta = Object.assign(meta, JSON.parse(fs.readFileSync(metaFile, 'utf8'))); } catch (e) {}
  const current = app.getVersion();
  if (meta.lastVersion && meta.lastVersion !== current && fs.readdirSync(storeDir()).length) {
    try {
      const bdir = path.join(userData(), 'backups');
      fs.mkdirSync(bdir, { recursive: true });
      fs.cpSync(storeDir(), path.join(bdir, `before-${current}_from-${meta.lastVersion}_${Date.now()}`), { recursive: true });
      fs.readdirSync(bdir).sort().slice(0, -5).forEach((n) => fs.rmSync(path.join(bdir, n), { recursive: true, force: true }));
    } catch (e) { /* a failed backup must never stop the app opening */ }
  }
  // Future versions: add migrations here, e.g.  if (meta.schema < 2) { ...upgrade files in place...; meta.schema = 2; }
  meta.lastVersion = current;
  try { fs.writeFileSync(metaFile, JSON.stringify(meta)); } catch (e) {}
}

/* ───────────── Save-file dialog (PDF / MP3 exports) ───────────── */
ipcMain.handle('file:save', async (_e, name, bytes) => {
  const ext = path.extname(name).slice(1) || 'bin';
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('downloads'), name),
    filters: [{ name: ext.toUpperCase() + ' file', extensions: [ext] }]
  });
  if (r.canceled || !r.filePath) return { canceled: true };
  fs.writeFileSync(r.filePath, Buffer.from(bytes));
  return { ok: true, path: r.filePath };
});

/* ───────────── AI (translate / better letters & emails) ───────────── */
function getKey() {
  try {
    const raw = fs.readFileSync(keyFile());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
  } catch (e) { return null; }
}
ipcMain.handle('ai:hasKey', () => !!getKey());
ipcMain.handle('ai:setKey', (_e, k) => {
  k = String(k || '').trim();
  if (!k) { fs.rmSync(keyFile(), { force: true }); return true; }
  fs.writeFileSync(keyFile(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(k) : Buffer.from(k, 'utf8'));
  return true;
});
ipcMain.handle('ai:run', async (_e, { prompt }) => {
  const key = getKey();
  if (!key) return { error: 'no_key' };
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 4096, messages: [{ role: 'user', content: String(prompt) }] })
    });
    const j = await r.json();
    if (!r.ok) return { error: (j.error && j.error.message) || ('HTTP ' + r.status), status: r.status };
    return { text: j.content.filter((b) => b.type === 'text').map((b) => b.text).join(''), truncated: j.stop_reason === 'max_tokens' };
  } catch (e) { return { error: 'Could not reach the AI service – check your internet connection.' }; }
});

/* ───────────── Updates (a prompt appears inside the app) ───────────── */
let updater = null, manualCheck = false;
const send = (d) => { if (win && !win.isDestroyed()) win.webContents.send('upd', d); };
function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    ({ autoUpdater: updater } = require('electron-updater'));
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = true;
    updater.on('update-available', (i) => send({ state: 'available', version: i.version }));
    updater.on('update-not-available', () => { if (manualCheck) send({ state: 'none', version: app.getVersion() }); manualCheck = false; });
    updater.on('download-progress', (p) => send({ state: 'progress', percent: Math.round(p.percent) }));
    updater.on('update-downloaded', (i) => send({ state: 'ready', version: i.version }));
    updater.on('error', () => { if (manualCheck) send({ state: 'error' }); manualCheck = false; });
    setTimeout(() => updater.checkForUpdates().catch(() => {}), 6000);
    setInterval(() => updater.checkForUpdates().catch(() => {}), 6 * 60 * 60 * 1000);
  } catch (e) { updater = null; }
}
ipcMain.handle('upd:check', async () => {
  manualCheck = true;
  if (!updater) { send({ state: 'none', version: app.getVersion() }); return; }
  try { await updater.checkForUpdates(); } catch (e) { send({ state: 'error' }); }
});
ipcMain.handle('upd:download', async () => {
  try { await updater.downloadUpdate(); }
  catch (e) {   // e.g. Mac builds that are not code-signed cannot self-install: open the download page instead
    if (RELEASES_URL) { shell.openExternal(RELEASES_URL); send({ state: 'fallback' }); }
  }
});
ipcMain.handle('upd:install', () => { if (updater) updater.quitAndInstall(); });

/* ───────────── Window & menu ───────────── */
function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 920, minWidth: 900, minHeight: 620,
    title: 'Cake Box Planner', backgroundColor: '#D7C2DE',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: true }
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const appItems = [
    { label: 'AI connection…', click: () => win && win.webContents.send('open-key') },
    { label: 'Open data folder', click: () => shell.openPath(userData()) },
    { label: 'Check for updates…', click: () => ipcMain.emit('menu-check') }
  ];
  const template = [
    ...(isMac ? [{ label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, ...appItems, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }] : []),
    { label: 'File', submenu: isMac ? [{ role: 'close' }] : [...appItems, { type: 'separator' }, { role: 'quit' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
    { label: 'Help', submenu: [{ label: 'Check for updates…', click: () => ipcMain.emit('menu-check') }, { label: `Version ${app.getVersion()}`, enabled: false }] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
ipcMain.on('menu-check', () => { manualCheck = true; if (updater) updater.checkForUpdates().catch(() => send({ state: 'error' })); else send({ state: 'none', version: app.getVersion() }); });

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  prepareData();
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'clipboard-sanitized-write'].includes(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ['media', 'clipboard-sanitized-write'].includes(perm));
  buildMenu();
  createWindow();
  setupUpdater();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
