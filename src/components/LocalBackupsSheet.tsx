import { FileDown, History, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import { exportJSON } from '../utils/backup';
import { MONTHS_SHORT } from '../utils/date';
import { backupData, deleteBackup, listBackups, saveBackup, type LocalBackup } from '../utils/localBackups';
import { Sheet } from './Sheet';

interface Props {
  open: boolean;
  onClose: () => void;
  onMessage: (text: string, ok?: boolean) => void;
}

const REASON_LABEL: Record<LocalBackup['reason'], string> = {
  auto: 'Automática',
  manual: 'Manual',
  'before-restore': 'Antes de restaurar',
};

function when(ts: number): string {
  const d = new Date(ts);
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return `Hoy, ${hhmm}`;
  if (d.toDateString() === yesterday.toDateString()) return `Ayer, ${hhmm}`;
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}, ${hhmm}`;
}

export function LocalBackupsSheet({ open, onClose, onMessage }: Props) {
  return open ? (
    <Sheet open title="Copias en este móvil" onClose={onClose}>
      <Body onClose={onClose} onMessage={onMessage} />
    </Sheet>
  ) : null;
}

function Body({ onClose, onMessage }: { onClose: () => void; onMessage: Props['onMessage'] }) {
  const { data, replaceAll } = useAppData();
  const [backups, setBackups] = useState<LocalBackup[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setBackups(await listBackups());
    } catch (err) {
      setError((err as Error).message);
      setBackups([]);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createNow = async () => {
    setBusy(true);
    try {
      await saveBackup(data, 'manual');
      await reload();
      onMessage('Copia guardada en este móvil.');
    } catch (err) {
      setError((err as Error).message || 'No se pudo guardar la copia.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async (b: LocalBackup) => {
    const ok = window.confirm(
      `¿Restaurar la copia del ${when(b.createdAt).toLowerCase()}?\n\n` +
        `Se sustituirán los datos actuales por los de la copia (${b.transactions} movimientos, ${b.recurring} fijos). ` +
        'Antes se guardará automáticamente una copia de cómo está ahora, por si te arrepientes.' +
        '\n\nSi tienes la sincronización activada, el cambio también llegará a tus otros dispositivos.',
    );
    if (!ok) return;
    setBusy(true);
    try {
      const restored = backupData(b);
      await saveBackup(data, 'before-restore');
      replaceAll(restored);
      onMessage('Copia restaurada.');
      onClose();
    } catch (err) {
      setError((err as Error).message || 'No se pudo restaurar.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (b: LocalBackup) => {
    if (!window.confirm(`¿Borrar la copia del ${when(b.createdAt).toLowerCase()}? No se puede deshacer.`)) return;
    try {
      await deleteBackup(b.id);
      await reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toFiles = async (b: LocalBackup) => {
    try {
      if (await exportJSON(backupData(b), b.createdAt)) onMessage('Copia guardada como archivo.');
    } catch (err) {
      setError((err as Error).message || 'No se pudo exportar.');
    }
  };

  return (
    <div className="space-y-4">
      <p className="px-1 text-[14px] leading-snug text-ios-gray">
        La app guarda sola una copia al día en la memoria de este móvil (las 14 últimas), además de una antes de
        cada restauración. No dependen de la nube. Si borras la app se pierden: para tener una copia fuera, usa
        «A Archivos» y elige «En mi iPhone».
      </p>

      <button onClick={() => void createNow()} disabled={busy} className="btn-primary">
        <Plus size={20} /> Crear copia ahora
      </button>

      {error && <p className="text-center text-[14px] text-ios-red">{error}</p>}

      {backups === null ? (
        <p className="py-6 text-center text-[15px] text-ios-gray">Cargando…</p>
      ) : backups.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-8 text-center">
          <History size={28} className="mb-2 text-ios-gray2" />
          <p className="text-[15px] text-ios-gray">Aún no hay copias en este móvil.</p>
        </div>
      ) : (
        <ul className="card divide-y divide-ios-gray5 overflow-hidden">
          {backups.map((b) => (
            <li key={b.id} className="px-4 py-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[16px] font-medium">{when(b.createdAt)}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    b.reason === 'auto'
                      ? 'bg-ios-gray6 text-ios-gray'
                      : b.reason === 'manual'
                        ? 'bg-ios-blue/15 text-ios-blue'
                        : 'bg-ios-orange/15 text-[#C93400]'
                  }`}
                >
                  {REASON_LABEL[b.reason]}
                </span>
              </div>
              <p className="text-[13px] text-ios-gray">
                {b.transactions} {b.transactions === 1 ? 'movimiento' : 'movimientos'} · {b.recurring}{' '}
                {b.recurring === 1 ? 'fijo' : 'fijos'}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => void restore(b)}
                  disabled={busy}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ios-blue/10 text-[14px] font-semibold text-ios-blue"
                >
                  <RotateCcw size={16} /> Restaurar
                </button>
                <button
                  onClick={() => void toFiles(b)}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ios-gray6 text-[14px] font-semibold text-ios-label"
                >
                  <FileDown size={16} /> A Archivos
                </button>
                <button
                  onClick={() => void remove(b)}
                  aria-label="Borrar copia"
                  className="flex h-9 w-10 items-center justify-center rounded-xl bg-ios-red/10 text-ios-red"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
