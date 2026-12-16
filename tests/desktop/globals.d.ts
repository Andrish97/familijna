import type {DesktopBridge} from '@verseon/core';
declare global {
  interface Window { verseon?: DesktopBridge }
}
