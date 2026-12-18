import {contextBridge, ipcRenderer} from 'electron';
import type {AppInfo, DesktopBridge, DesktopLoginResult, DisplayInfo, Grant, LanStatus, Plan, Scope, ToolWindow} from '@verseon/core';

// Wąskie API dla interfejsu. Bez dostępu do Node, plików ani dowolnego IPC.
const bridge: DesktopBridge = {
  channel: __VERSEON_CHANNEL__,
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info') as Promise<AppInfo>,
  displays: () => ipcRenderer.invoke('displays:list') as Promise<DisplayInfo[]>,
  login: (login: string, password: string) => ipcRenderer.invoke('auth:login', String(login), String(password)) as Promise<DesktopLoginResult>,
  placeCaptcha: rect => ipcRenderer.invoke('login:place', {x: Number(rect.x), y: Number(rect.y), width: Number(rect.width), height: Number(rect.height)}) as Promise<void>,
  onCaptcha: listener => {
    const handler = (_e: unknown, ready: unknown) => listener(ready === true);
    ipcRenderer.on('login:captcha', handler);
    // Widok mógł wydać token, zanim okno zaczęło słuchać: bieżący stan od razu.
    void ipcRenderer.invoke('login:captcha-state').then(ready => listener(ready === true));
    return () => { ipcRenderer.removeListener('login:captcha', handler); };
  },
  openWindow: (kind: ToolWindow, lang: string) => ipcRenderer.invoke('window:open', String(kind), String(lang)) as Promise<void>,
  data: () => ipcRenderer.invoke('data:info') as Promise<{schemaVersion: number}>,
  plans: {
    list: (template: boolean) => ipcRenderer.invoke('plans:list', Boolean(template)) as Promise<Plan[]>,
    get: (id: string) => ipcRenderer.invoke('plans:get', String(id)) as Promise<Plan | null>,
    save: (plan: Plan) => ipcRenderer.invoke('plans:save', plan) as Promise<void>,
  },
  lan: {
    status: () => ipcRenderer.invoke('lan:status') as Promise<LanStatus>,
    start: () => ipcRenderer.invoke('lan:start') as Promise<LanStatus>,
    stop: () => ipcRenderer.invoke('lan:stop') as Promise<LanStatus>,
    grant: (label: string, scope: Scope, outputId: string | null) =>
      ipcRenderer.invoke('lan:grant', String(label), String(scope), outputId === null ? null : String(outputId)) as Promise<Grant>,
    revoke: (grantId: string) => ipcRenderer.invoke('lan:revoke', String(grantId)) as Promise<LanStatus>,
  },
};

contextBridge.exposeInMainWorld('verseon', bridge);
