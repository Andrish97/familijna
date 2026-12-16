import {contextBridge, ipcRenderer} from 'electron';
import type {AppInfo, DesktopBridge, DisplayInfo} from '@verseon/core';

// Wąskie API dla interfejsu. Bez dostępu do Node, plików ani dowolnego IPC.
const bridge: DesktopBridge = {
  channel: __VERSEON_CHANNEL__,
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info') as Promise<AppInfo>,
  displays: () => ipcRenderer.invoke('displays:list') as Promise<DisplayInfo[]>,
};

contextBridge.exposeInMainWorld('verseon', bridge);
