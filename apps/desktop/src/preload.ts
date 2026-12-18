import {contextBridge, ipcRenderer} from 'electron';
import type {AppInfo, DesktopBridge, DesktopLoginResult, DisplayInfo, Plan, ToolWindow} from '@verseon/core';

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
  plans: {
    list: (template: boolean) => ipcRenderer.invoke('plans:list', Boolean(template)) as Promise<Plan[]>,
    get: (id: string) => ipcRenderer.invoke('plans:get', String(id)) as Promise<Plan | null>,
    save: (plan: Plan) => ipcRenderer.invoke('plans:save', plan) as Promise<void>,
  },
};

contextBridge.exposeInMainWorld('verseon', bridge);
