const { contextBridge, ipcRenderer } = require("electron");

// The only desktop capabilities the web app can reach.
contextBridge.exposeInMainWorld("brsDesktop", {
  isDesktop: true,
  platform: process.platform,
  flash: () => ipcRenderer.send("brs:flash"),
  setBadge: (count) => ipcRenderer.send("brs:badge", count),
  getAutoLaunch: () => ipcRenderer.invoke("brs:get-autolaunch"),
  setAutoLaunch: (enabled) => ipcRenderer.invoke("brs:set-autolaunch", Boolean(enabled)),
});
