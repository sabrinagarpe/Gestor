import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getSyncStatus, requestSync, subscribeSync } from '../utils/cloudSync';

/** Distancia (px, ya amortiguada) a partir de la cual al soltar se sincroniza */
const THRESHOLD = 70;
const MAX_PULL = 110;
/** Posición en la que se queda el indicador mientras sincroniza */
const HOLD = 56;
const MIN_SPIN_MS = 600;
const MAX_WAIT_MS = 15_000;

/** Espera a que termine la sincronización en curso (o un máximo de tiempo) */
function waitForSync(): Promise<void> {
  return new Promise((resolve) => {
    if (getSyncStatus().state !== 'syncing') return resolve();
    const timer = setTimeout(done, MAX_WAIT_MS);
    const unsub = subscribeSync(() => getSyncStatus().state !== 'syncing' && done());
    function done() {
      clearTimeout(timer);
      unsub();
      resolve();
    }
  });
}

/**
 * «Deslizar para actualizar»: con la página arriba del todo, arrastrar hacia abajo y soltar
 * lanza una sincronización con la nube. Solo está activo con la sincronización activada.
 */
export function PullToRefresh({ active }: { active: boolean }) {
  const sync = useSyncExternalStore(subscribeSync, getSyncStatus);
  const enabled = active && sync.enabled;

  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const axis = useRef<'v' | 'h' | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const setP = (p: number) => {
      pullRef.current = p;
      setPull(p);
    };

    const reset = () => {
      start.current = null;
      axis.current = null;
    };

    const onStart = (e: TouchEvent) => {
      reset();
      if (refreshingRef.current || e.touches.length !== 1) return;
      // Solo arriba del todo y sin ninguna hoja modal abierta (bloquean el scroll del body)
      if (window.scrollY > 0 || document.body.style.overflow === 'hidden') return;
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY };
    };

    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const t = e.touches[0];
      const dx = t.clientX - start.current.x;
      const dy = t.clientY - start.current.y;

      if (!axis.current) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // Deslizar en horizontal (p. ej. para eliminar una fila) o hacia arriba no es «actualizar»
        axis.current = Math.abs(dy) > Math.abs(dx) && dy > 0 ? 'v' : 'h';
      }
      if (axis.current !== 'v') return;

      if (dy <= 0 || window.scrollY > 0) {
        setP(0);
        return;
      }
      if (e.cancelable) e.preventDefault();
      // Resistencia progresiva, como en iOS
      const next = Math.min(MAX_PULL, dy * 0.5);
      if (pullRef.current < THRESHOLD && next >= THRESHOLD) navigator.vibrate?.(10);
      setP(next);
    };

    const onEnd = async () => {
      const wasVertical = axis.current === 'v';
      reset();
      if (!wasVertical) return;
      if (pullRef.current < THRESHOLD) {
        setP(0);
        return;
      }

      refreshingRef.current = true;
      setRefreshing(true);
      setMessage(null);
      setP(HOLD);

      const t0 = Date.now();
      requestSync();
      await waitForSync();
      const elapsed = Date.now() - t0;
      if (elapsed < MIN_SPIN_MS) await new Promise((r) => setTimeout(r, MIN_SPIN_MS - elapsed));

      const s = getSyncStatus();
      if (s.state === 'offline') setMessage('Sin conexión');
      else if (s.state === 'error') setMessage(s.error ?? 'Error al sincronizar');
      else setMessage('Sincronizado');

      refreshingRef.current = false;
      setRefreshing(false);
      setP(0);
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [enabled]);

  // El mensaje de resultado desaparece solo
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 2000);
    return () => clearTimeout(t);
  }, [message]);

  if (!enabled) return null;

  const visible = pull > 0 || refreshing;
  const progress = Math.min(1, pull / THRESHOLD);
  const ready = pull >= THRESHOLD;
  const isError = message && message !== 'Sincronizado';

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center"
      style={{ top: 'var(--safe-top)' }}
      aria-live="polite"
    >
      <div
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ios-blue shadow-[0_2px_10px_rgba(0,0,0,0.12)]"
        style={{
          transform: `translateY(${visible ? pull - 44 : -60}px)`,
          opacity: visible ? Math.max(0.3, progress) : 0,
          // Mientras se arrastra sigue al dedo; al soltar vuelve con animación
          transition: start.current ? 'none' : 'transform 0.25s ease, opacity 0.25s ease',
        }}
        aria-label={refreshing ? 'Sincronizando' : undefined}
      >
        <RefreshCw
          size={20}
          strokeWidth={2.4}
          className={refreshing ? 'animate-spin' : ''}
          style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)`, opacity: ready ? 1 : 0.6 }}
        />
      </div>
      {message && !visible && (
        <div
          className={`animate-fade-in mt-2 rounded-full px-3 py-1.5 text-[13px] font-medium shadow-[0_2px_10px_rgba(0,0,0,0.12)] ${
            isError ? 'bg-ios-red text-white' : 'bg-white text-ios-label'
          }`}
        >
          {message}
        </div>
      )}
    </div>
  );
}
