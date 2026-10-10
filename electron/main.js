// Build Right Studios Pager - desktop shell.
// Keeps running in the system tray when the window is closed so pages still
// ring, flashes the taskbar on alerts and can start with the computer.
const { app, BrowserWindow, ipcMain, Menu, nativeImage, session, shell, Tray } = require("electron");
const path = require("path");
const pkg = require("../package.json");

const DEV_URL = "http://localhost:3000";
const APP_URL = (process.env.BRS_APP_URL || (pkg.config && pkg.config.appUrl) || "").replace(/\/+$/, "");
const ICON = path.join(__dirname, "assets", "icon.png");
const TRAY_ICON = path.join(__dirname, "assets", "tray.png");

let win = null;
let tray = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

app.setAppUserModelId("com.buildrightstudios.pager");

function startUrl() {
  if (!app.isPackaged) return `${DEV_URL}/#/app`;
  if (APP_URL) return `${APP_URL}/#/app`;
  // Offline fallback: the bundled web build. Add "null" to CORS_ORIGINS on the
  // API if you ship without an appUrl, because file:// pages send Origin: null.
  return `file://${path.join(__dirname, "..", "build", "index.html")}#/app`;
}

function appOrigin() {
  try {
    return new URL(startUrl()).origin;
  } catch {
    return "";
  }
}

function showWindow() {
  if (!win) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: "BRS Pager",
    icon: ICON,
    backgroundColor: "#0b0b0e",
    autoHideMenuBar: true,
    show: !process.argv.includes("--hidden"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Keep sockets, timers and alarm audio alive while minimised to the tray.
      backgroundThrottling: false,
    },
  });

  win.loadURL(startUrl());

  win.on("close", (event) => {
    if (!quitting) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on("closed", () => {
    win = null;
  });
  win.on("focus", () => win && win.flashFrame(false));

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Google sign-in needs its popup inside the app; everything else opens in the browser.
    if (url.startsWith("https://accounts.google.com/")) return { action: "allow" };
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    const origin = appOrigin();
    if (origin && !url.startsWith(origin) && !url.startsWith("file://")) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
}

function createTray() {
  const image = nativeImage.createFromPath(TRAY_ICON).resize({ width: 16, height: 16 });
  tray = new Tray(image);
  tray.setToolTip("BRS Pager");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open BRS Pager", click: showWindow },
      { type: "separator" },
      {
        label: "Quit",
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on("click", showWindow);
}

ipcMain.on("brs:flash", () => {
  if (win && !win.isFocused()) win.flashFrame(true);
});
ipcMain.on("brs:badge", (_event, count) => {
  const n = Number(count) || 0;
  app.setBadgeCount(n);
  if (tray) tray.setToolTip(n ? `BRS Pager (${n} alert${n === 1 ? "" : "s"})` : "BRS Pager");
});
ipcMain.handle("brs:get-autolaunch", () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle("brs:set-autolaunch", (_event, enabled) => {
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled), args: ["--hidden"] });
  return app.getLoginItemSettings().openAtLogin;
});

app.on("second-instance", showWindow);

app.whenReady().then(() => {
  // Voice channels need the microphone; pages need notifications.
  const allowed = new Set(["media", "notifications", "clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: "File", submenu: [{ label: "Quit", accelerator: "CmdOrCtrl+Q", click: () => { quitting = true; app.quit(); } }] },
      { label: "View", submenu: [{ role: "reload" }, { role: "togglefullscreen" }, ...(app.isPackaged ? [] : [{ role: "toggleDevTools" }])] },
    ])
  );
  createWindow();
  createTray();
});

app.on("activate", showWindow);
app.on("before-quit", () => {
  quitting = true;
});
app.on("window-all-closed", () => {
  // Stay alive in the tray; quit only from the tray menu (or Cmd+Q).
});
