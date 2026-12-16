import type {DesktopBridge} from '@verseon/core';

declare global {
  interface Window {
    /** Obecne tylko w aplikacji desktopowej (preload Electrona). */
    verseon?: DesktopBridge;
  }
}

export const desktop = (): DesktopBridge | undefined => window.verseon;
