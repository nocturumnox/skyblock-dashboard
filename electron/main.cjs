// Optional Electron shell: `npm i -D electron && npm run electron`.
const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');

app.whenReady().then(async () => {
  const { loadConfig } = await import(path.join(__dirname, '..', 'src', 'config.js'));
  const port = loadConfig().port;
  await import(path.join(__dirname, '..', 'src', 'server.js'));
  const win = new BrowserWindow({ width: 1400, height: 900, backgroundColor: '#0e1116', title: 'SkyBlock Planner', autoHideMenuBar: true });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 50; i++) { try { await fetch(url + '/api/status'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  win.loadURL(url);
});
app.on('window-all-closed', () => app.quit());
