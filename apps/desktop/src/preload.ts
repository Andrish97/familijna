import {contextBridge, ipcRenderer} from 'electron';
import type {AppInfo, DesktopBridge, DesktopLoginResult, DisplayInfo} from '@verseon/core';

// Wąskie API dla interfejsu. Bez dostępu do Node, plików ani dowolnego IPC.
const bridge: DesktopBridge = {
  channel: __VERSEON_CHANNEL__,
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info') as Promise<AppInfo>,
  displays: () => ipcRenderer.invoke('displays:list') as Promise<DisplayInfo[]>,
  login: (lang: string) => ipcRenderer.invoke('auth:browser-login', lang) as Promise<DesktopLoginResult>,
  cancelLogin: () => ipcRenderer.invoke('auth:browser-cancel') as Promise<void>,
};

contextBridge.exposeInMainWorld('verseon', bridge);
