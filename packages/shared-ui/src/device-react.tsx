import {useEffect, useState} from 'react';
import {deviceProfile, guardState, readEnv, sheetLayout, type DeviceProfile, type GuardRule, type GuardState} from './device';
import {installKeyboard} from './keyboard';

/** Profil urządzenia odświeżany przy zmianie rozmiaru, obrocie i powiększeniu. */
export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState(() => deviceProfile(readEnv()));
  useEffect(() => {
    let frame = 0;
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setProfile(deviceProfile(readEnv()))); };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, []);
  return profile;
}

/** Atrybuty <html> czytane przez style: data-device, data-input, data-compact, data-sheet, data-keyboard. */
export function useDeviceAttributes(): DeviceProfile {
  const p = useDeviceProfile();
  useEffect(installKeyboard, []);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.device = p.formFactor;
    root.dataset.input = p.touch ? 'touch' : 'pointer';
    root.toggleAttribute('data-compact', p.formFactor === 'phone' || p.viewportWidth <= 600);
    root.toggleAttribute('data-sheet', sheetLayout(p));
    root.toggleAttribute('data-keyboard', p.keyboard);
  }, [p]);
  return p;
}

export function useGuardState(rule?: GuardRule): GuardState {
  return guardState(useDeviceProfile(), rule);
}
