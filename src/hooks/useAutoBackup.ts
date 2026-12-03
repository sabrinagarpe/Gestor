import { useEffect, useRef } from 'react';
import type { AppData } from '../types';
import { autoBackupIfDue } from '../utils/localBackups';

const CHECK_DELAY_MS = 4000;

/**
 * Copia automática en el móvil (una al día como máximo) con la app desbloqueada:
 * unos segundos después de abrirla, para que antes haya podido sincronizar,
 * y después de cada cambio.
 */
export function useAutoBackup(data: AppData, active: boolean): void {
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => {
      autoBackupIfDue(dataRef.current).catch((err) => console.warn('Copia automática no guardada', err));
    }, CHECK_DELAY_MS);
    return () => clearTimeout(t);
  }, [data, active]);
}
