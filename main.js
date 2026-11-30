const { app, BrowserWindow, Menu, shell, dialog, session, Notification } = require("electron");
const fs = require("fs");
const path = require("path");
const cfg = require("./config.json");

const ALLOWED_HOSTS = ["claude.ai", "anthropic.com", "claude.com", "google.com", "gstatic.com", "googleusercontent.com", "apple.com", "microsoftonline.com", "live.com"];
const isAllowed = (u) => { try { const h = new URL(u).hostname; return ALLOWED_HOSTS.some((d) => h === d || h.endsWith("." + d)); } catch { return false; } };

const stateFile = () => path.join(app.getPath("userData"), "window.json");
const loadState = () => { try { return JSON.parse(fs.readFileSync(stateFile(), "utf8")); } catch { return { width: 1440, height: 900 }; } };
const saveState = (w) => { try { if (!w.isMinimized() && !w.isFullScreen()) fs.writeFileSync(stateFile(), JSON.stringify({ ...w.getBounds(), max: w.isMaximized() })); } catch {} };

let win;
function createWindow() {
  const st = loadState();
  win = new BrowserWindow({
    width: st.width || 1440, height: st.height || 900, x: st.x, y: st.y,
    minWidth: 1000, minHeight: 640, title: cfg.title, backgroundColor: "#ffffff",
    icon: path.join(__dirname, "build", "icon.png"), autoHideMenuBar: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  if (st.max) win.maximize();
  // Present as a normal Chrome browser (some sign-in pages reject "Electron" in the user agent).
  win.webContents.setUserAgent(win.webContents.getUserAgent().replace(/\s*Electron\/[\d.]+/i, "").replace(/\s*notyi-studio\/[\d.]+/i, ""));
  win.loadURL(cfg.appUrl);
  win.on("close", () => saveState(win));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowed(url)) return { action: "allow" };
    shell.openExternal(url); return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => { if (!isAllowed(url)) { e.preventDefault(); shell.openExternal(url); } });
  win.webContents.on("did-fail-load", (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(
      `<body style="font-family:system-ui;text-align:center;padding:12vh 24px;color:#333"><h2>Can't reach StoryLab</h2><p>Check your internet connection, then press <b>Ctrl/Cmd + R</b> to try again.</p><p style="color:#999;font-size:12px">${desc}</p></body>`));
  });
}

function notify(title, body) { try { new Notification({ title, body }).show(); } catch {} }

function cmp(a, b) { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; }
async function checkUpdate(manual) {
  if (!cfg.updateRepo) { if (manual) dialog.showMessageBox(win, { message: "Updates aren't set up yet.", detail: "No update repository is configured in this build." }); return; }
  try {
    const r = await fetch(`https://api.github.com/repos/${cfg.updateRepo}/releases/latest`, { headers: { "User-Agent": "notyi-studio" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const rel = await r.json(); const latest = String(rel.tag_name || "").replace(/^v/, "");
    if (latest && cmp(latest, app.getVersion()) > 0) {
      const { response } = await dialog.showMessageBox(win, { type: "info", buttons: ["Download update", "Later"], defaultId: 0, message: `NOTYi Studio ${latest} is available`, detail: `You have ${app.getVersion()}. StoryLab itself always updates by itself; this is an update to the app window.` });
      if (response === 0) shell.openExternal(rel.html_url);
    } else if (manual) dialog.showMessageBox(win, { message: "You're up to date.", detail: `NOTYi Studio ${app.getVersion()}` });
  } catch (e) { if (manual) dialog.showMessageBox(win, { type: "warning", message: "Couldn't check for updates.", detail: String(e.message || e) }); }
}

function buildMenu() {
  const mac = process.platform === "darwin";
  const tpl = [
    ...(mac ? [{ role: "appMenu" }] : []),
    { label: "File", submenu: [{ label: "Reload StoryLab", accelerator: "CmdOrCtrl+R", click: () => win && win.webContents.reload() }, { label: "Check for app updates…", click: () => checkUpdate(true) }, mac ? { role: "close" } : { role: "quit" }] },
    { role: "editMenu" },
    { label: "View", submenu: [{ role: "togglefullscreen" }, { role: "resetZoom" }, { role: "zoomIn", accelerator: "CmdOrCtrl+=" }, { role: "zoomOut" }, { type: "separator" }, { role: "toggleDevTools" }] },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(["notifications", "clipboard-sanitized-write", "fullscreen", "media"].includes(perm)));
    buildMenu(); createWindow(); setTimeout(() => checkUpdate(false), 8000);
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
