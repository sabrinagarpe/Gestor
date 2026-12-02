import { useCallback, useEffect, useState } from 'react';
import { hasPin } from '../utils/pin';

/**
 * La app arranca siempre bloqueada y se vuelve a bloquear en cuanto pasa a
 * segundo plano (en iOS las PWA no se recargan al volver, solo se reanudan).
 */
export function useLock() {
  const [pinConfigured, setPinConfigured] = useState(() => hasPin());
  const [locked, setLocked] = useState(true);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') setLocked(true);
    };
    const onPageHide = () => setLocked(true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  const unlock = useCallback(() => setLocked(false), []);
  const lock = useCallback(() => setLocked(true), []);
  const markPinConfigured = useCallback((value: boolean) => setPinConfigured(value), []);

  return { pinConfigured, locked, unlock, lock, markPinConfigured };
}
