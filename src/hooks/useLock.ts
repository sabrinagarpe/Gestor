import { useCallback, useEffect, useRef, useState } from 'react';
import { isBiometricInProgress } from '../utils/biometric';
import { hasPin, isLockEnabled, saveLockEnabled } from '../utils/pin';

/**
 * Si la página se recarga justo después de desbloquear (p. ej. cuando el service worker
 * instala una versión nueva y recarga la app sola), no se vuelve a pedir el PIN/Face ID.
 * sessionStorage se borra al cerrar la app del todo, así que una apertura nueva siempre pide PIN.
 */
const UNLOCKED_AT_KEY = 'gestor.unlockedAt';
const RELOAD_GRACE_MS = 20_000;

function recentlyUnlocked(): boolean {
  try {
    const t = Number(sessionStorage.getItem(UNLOCKED_AT_KEY));
    return t > 0 && Date.now() - t < RELOAD_GRACE_MS;
  } catch {
    return false;
  }
}

function rememberUnlock(at: number | null) {
  try {
    if (at === null) sessionStorage.removeItem(UNLOCKED_AT_KEY);
    else sessionStorage.setItem(UNLOCKED_AT_KEY, String(at));
  } catch {
    /* sin sessionStorage: simplemente se pedirá PIN tras recargar */
  }
}

/**
 * La app arranca bloqueada y se vuelve a bloquear en cuanto pasa a segundo plano
 * (en iOS las PWA no se recargan al volver, solo se reanudan).
 */
export function useLock() {
  const [pinConfigured, setPinConfigured] = useState(() => hasPin());
  const [lockEnabled, setLockEnabledState] = useState(() => isLockEnabled());
  const lockEnabledRef = useRef(lockEnabled);
  lockEnabledRef.current = lockEnabled;
  const [locked, setLocked] = useState(() => hasPin() && isLockEnabled() && !recentlyUnlocked());

  useEffect(() => {
    // El diálogo de Face ID puede ocultar momentáneamente la página (también justo al cerrarse):
    // no re-bloquear entonces. Con la seguridad desactivada, nunca se bloquea sola.
    const shouldLock = () => lockEnabledRef.current && !isBiometricInProgress();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && shouldLock()) setLocked(true);
    };
    const onPageHide = () => {
      if (shouldLock()) setLocked(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  const unlock = useCallback(() => {
    rememberUnlock(Date.now());
    setLocked(false);
  }, []);
  const lock = useCallback(() => {
    rememberUnlock(null);
    setLocked(true);
  }, []);
  const markPinConfigured = useCallback((value: boolean) => setPinConfigured(value), []);
  const setLockEnabled = useCallback((enabled: boolean) => {
    saveLockEnabled(enabled);
    setLockEnabledState(enabled);
    if (!enabled) setLocked(false);
  }, []);

  return { pinConfigured, locked, unlock, lock, markPinConfigured, lockEnabled, setLockEnabled };
}
