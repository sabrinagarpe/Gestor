import { useEffect, useRef } from 'react';
import type { AppData } from '../types';
import { buildSchedule, isPushEnabled, syncPush } from '../utils/push';

/**
 * Mantiene al día en el servidor la lista de gastos fijos (si las notificaciones
 * están activadas): al abrir la app y cada vez que cambia un gasto fijo.
 */
export function usePushSync(data: AppData): void {
  const scheduleKey = JSON.stringify(buildSchedule(data));
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    if (!isPushEnabled()) return;
    const t = setTimeout(() => {
      syncPush(dataRef.current).catch((err) => console.warn('No se pudo sincronizar las notificaciones', err));
    }, 1500);
    return () => clearTimeout(t);
  }, [scheduleKey]);
}
