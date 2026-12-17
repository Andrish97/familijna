import {contextBridge, ipcRenderer} from 'electron';
import type {AppInfo, DesktopBridge, DesktopLoginResult, DisplayInfo, LocalProject, ToolWindow} from '@verseon/core';

// Wąskie API dla interfejsu. Bez dostępu do Node, plików ani dowolnego IPC.
const bridge: DesktopBridge = {
  channel: __VERSEON_CHANNEL__,
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info') as Promise<AppInfo>,
  displays: () => ipcRenderer.invoke('displays:list') as Promise<DisplayInfo[]>,
  login: (lang: string) => ipcRenderer.invoke('auth:browser-login', lang) as Promise<DesktopLoginResult>,
  cancelLogin: () => ipcRenderer.invoke('auth:browser-cancel') as Promise<void>,
  openWindow: (kind: ToolWindow, lang: string) => ipcRenderer.invoke('window:open', String(kind), String(lang)) as Promise<void>,
  data: () => ipcRenderer.invoke('data:info') as Promise<{schemaVersion: number}>,
  projects: {
    list: () => ipcRenderer.invoke('projects:list') as Promise<LocalProject[]>,
    create: (name: string) => ipcRenderer.invoke('projects:create', String(name)) as Promise<LocalProject>,
    open: (id: string) => ipcRenderer.invoke('projects:open', String(id)) as Promise<LocalProject>,
  },
};

contextBridge.exposeInMainWorld('verseon', bridge);
