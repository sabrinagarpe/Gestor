import { useCallback, useEffect, useRef } from 'react';
import { getSyncConfig, runSync } from '../utils/cloudSync';
import { useAppData } from './useAppData';

const DEBOUNCE_MS = 2000;

/**
 * Sincroniza con la nube (si está activada) al abrir/desbloquear la app, al volver a
 * ella, al recuperar la conexión, tras cada cambio (con 2 s de margen) y a petición.
 */
export function useCloudSync(active: boolean): void {
  const { data, applySynced } = useAppData();
  const dataRef = useRef(data);
  dataRef.current = data;
  const running = useRef(false);
  const again = useRef(false);

  const run = useCallback(async () => {
    if (!getSyncConfig()) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        again.current = false;
        await runSync(() => dataRef.current, applySynced);
      } while (again.current);
    } finally {
      running.current = false;
    }
  }, [applySynced]);

  // Al activarse (desbloquear) y ante eventos del sistema
  useEffect(() => {
    if (!active) return;
    void run();
    const onVisible = () => document.visibilityState === 'visible' && void run();
    const onRequest = () => void run();
    window.addEventListener('online', onRequest);
    window.addEventListener('mg-sync-request', onRequest);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onRequest);
      window.removeEventListener('mg-sync-request', onRequest);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active, run]);

  // Tras cada cambio de datos
  useEffect(() => {
    if (!active || !getSyncConfig()) return;
    const t = setTimeout(() => void run(), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [data, active, run]);
}
