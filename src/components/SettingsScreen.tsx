import {
  Bell,
  BellRing,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  RefreshCw,
  Trash2,
  FileJson,
  FileSpreadsheet,
  Fingerprint,
  HardDrive,
  History,
  KeyRound,
  Lock,
  LockOpen,
  Plus,
  ScanFace,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getSettings, useAppData } from '../hooks/useAppData';
import type { Category } from '../types';
import { exportCSV, exportJSON, getLastFileExport, readBackupFile } from '../utils/backup';
import { listBackups, saveBackup } from '../utils/localBackups';
import {
  biometricErrorMessage,
  disableBiometric,
  enableBiometric,
  isBiometricAvailable,
  isBiometricEnabled,
} from '../utils/biometric';
import { isCryptoAvailable } from '../utils/cloudCrypto';
import { biometricTexts } from '../utils/platform';
import { deleteCloudCopy, disableSyncLocal, getSyncStatus, requestSync, subscribeSync } from '../utils/cloudSync';
import { disablePush, enablePush, getPushSupport, isPushEnabled, sendTestPush } from '../utils/push';
import { CloudSyncSheet } from './CloudSyncSheet';
import { LocalBackupsSheet } from './LocalBackupsSheet';
import { Toggle } from './Toggle';

/** "hoy", "ayer", "hace 5 días" */
function formatAgo(ts: number): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(ts))) / 86_400_000);
  if (days <= 0) return 'hoy';
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}

function formatLastSync(ts: number | null): string {
  if (!ts) return 'Aún no sincronizado';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Sincronizado hace unos segundos';
  if (diff < 3_600_000) return `Sincronizado hace ${Math.floor(diff / 60_000)} min`;
  const d = new Date(ts);
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString()
    ? `Sincronizado hoy a las ${hhmm}`
    : `Sincronizado el ${d.getDate()}/${d.getMonth() + 1} a las ${hhmm}`;
}
import { CategoryForm } from './CategoryForm';
import { CategoryIcon } from './CategoryIcon';
import { ChangePinSheet } from './ChangePinSheet';
import { ConfirmPinSheet } from './ConfirmPinSheet';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  onLock: () => void;
  /** Pedir PIN/Face ID al abrir la app (preferencia de este dispositivo) */
  lockEnabled: boolean;
  onLockEnabledChange: (enabled: boolean) => void;
}

export function SettingsScreen({ onLock, lockEnabled, onLockEnabledChange }: Props) {
  const [confirmDisableOpen, setConfirmDisableOpen] = useState(false);

  const toggleLock = (next: boolean) => {
    if (next) {
      onLockEnabledChange(true);
      flash('La app volverá a pedir el PIN al abrirla.');
      return;
    }
    const ok = window.confirm(
      'Si desactivas la seguridad, la app se abrirá sin pedir PIN ni ' +
        bio.name +
        '. Cualquiera que tenga tu móvil desbloqueado podrá ver tus cuentas.\n\n' +
        'Tu PIN se conserva por si quieres volver a activarla. ¿Continuar?',
    );
    if (ok) setConfirmDisableOpen(true);
  };
  const { data, replaceAll, updateSettings } = useAppData();
  const settings = getSettings(data);
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [bioAvailable, setBioAvailable] = useState<boolean | null>(null);
  const [bioOn, setBioOn] = useState(() => isBiometricEnabled());

  useEffect(() => {
    void isBiometricAvailable().then(setBioAvailable);
  }, []);

  const sync = useSyncExternalStore(subscribeSync, getSyncStatus);
  const [syncSheetOpen, setSyncSheetOpen] = useState(false);

  const disableSync = () => {
    if (
      window.confirm(
        'Se dejará de sincronizar este dispositivo. Tus datos se quedan en el móvil y la copia de la nube no se borra. ¿Continuar?',
      )
    ) {
      disableSyncLocal();
      flash('Sincronización desactivada en este dispositivo.');
    }
  };

  const removeCloudCopy = async () => {
    if (
      !window.confirm(
        'Se BORRARÁ la copia cifrada de la nube y se desactivará la sincronización en todos tus dispositivos. Los datos de este móvil no se tocan. No se puede deshacer. ¿Continuar?',
      )
    ) {
      return;
    }
    try {
      await deleteCloudCopy();
      flash('Copia de la nube borrada.');
    } catch (err) {
      flash((err as Error).message, false);
    }
  };

  const pushSupport = getPushSupport();
  const [pushOn, setPushOn] = useState(() => isPushEnabled());
  const [pushBusy, setPushBusy] = useState(false);

  const togglePush = async (next: boolean) => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (next) {
        await enablePush(data);
        setPushOn(true);
        flash('Notificaciones activadas. Te avisaré la tarde antes de cada gasto fijo.');
      } else {
        await disablePush();
        setPushOn(false);
        flash('Notificaciones desactivadas.');
      }
    } catch (err) {
      setPushOn(isPushEnabled());
      flash((err as Error).message || 'No se pudieron activar las notificaciones.', false);
    } finally {
      setPushBusy(false);
    }
  };

  const testPush = async () => {
    try {
      await sendTestPush();
      flash('Notificación de prueba enviada.');
    } catch (err) {
      setPushOn(isPushEnabled());
      flash((err as Error).message, false);
    }
  };

  const bio = biometricTexts();

  const toggleBiometric = async (next: boolean) => {
    if (!next) {
      disableBiometric();
      setBioOn(false);
      flash(`Desbloqueo ${bio.with} desactivado.`);
      return;
    }
    try {
      await enableBiometric();
      setBioOn(true);
      flash(`Desbloqueo ${bio.with} activado. La próxima vez podrás entrar así.`);
    } catch (err) {
      const msg = biometricErrorMessage(err);
      if (msg) flash(msg, false);
    }
  };

  const flash = (text: string, ok = true) => {
    setMessage({ text, ok });
    setTimeout(() => setMessage(null), 4000);
  };

  const usage = (id: string) =>
    data.transactions.filter((t) => t.categoryId === id).length + data.recurring.filter((r) => r.categoryId === id).length;

  const [backupsOpen, setBackupsOpen] = useState(false);
  const [lastLocal, setLastLocal] = useState<{ at: number; count: number } | null>(null);
  const [lastFile, setLastFile] = useState(() => getLastFileExport());

  const refreshBackupInfo = async () => {
    try {
      const list = await listBackups();
      setLastLocal(list.length ? { at: list[0].createdAt, count: list.length } : null);
    } catch {
      setLastLocal(null);
    }
    setLastFile(getLastFileExport());
  };

  useEffect(() => {
    void refreshBackupInfo();
  }, []);

  const daysSinceFile = lastFile ? Math.floor((Date.now() - lastFile) / 86_400_000) : null;
  const fileStale = daysSinceFile === null || daysSinceFile >= 14;

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imported = await readBackupFile(file);
      const ok = window.confirm(
        `Se restaurarán ${imported.transactions.length} movimientos, ${imported.recurring.length} gastos fijos y ${imported.categories.length} categorías.\n\nLos datos actuales de este dispositivo se SUSTITUIRÁN. ¿Continuar?`,
      );
      if (ok) {
        await saveBackup(data, 'before-restore').catch(() => null);
        replaceAll(imported);
        flash('Copia de seguridad restaurada correctamente.');
        void refreshBackupInfo();
      }
    } catch (err) {
      flash((err as Error).message || 'No se pudo importar el archivo.', false);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <div>
      <ScreenHeader title="Ajustes" />

      {/* Presupuesto */}
      <h2 className="section-title">Presupuesto</h2>
      <div className="card overflow-hidden">
        <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5856D6] text-white">
            <History size={18} />
          </span>
          <span className="min-w-0 flex-1 text-[17px] leading-tight">Pasar el saldo sobrante al mes siguiente</span>
          <Toggle
            checked={settings.carryOver}
            onChange={(v) => updateSettings({ carryOver: v })}
            label="Pasar el saldo sobrante al mes siguiente"
          />
        </div>
      </div>
      <p className="px-4 pt-2 text-[13px] text-ios-gray">
        Lo que te sobre (o te falte) al acabar un mes se suma al presupuesto del siguiente. Útil si cobras a final de
        mes: la nómina del 30 de noviembre contará para diciembre.
      </p>

      {/* Categorías */}
      <h2 className="section-title">Categorías</h2>
      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        {data.categories.map((c) => (
          <button
            key={c.id}
            className="list-row"
            onClick={() => {
              setEditingCategory(c);
              setCategoryFormOpen(true);
            }}
          >
            <CategoryIcon icon={c.icon} color={c.color} size={32} />
            <span className="min-w-0 flex-1 truncate text-[17px]">{c.name}</span>
            <span className="text-[15px] text-ios-gray">{usage(c.id) || ''}</span>
            <ChevronRight size={18} className="text-ios-gray2" />
          </button>
        ))}
        <button
          className="list-row text-ios-blue"
          onClick={() => {
            setEditingCategory(null);
            setCategoryFormOpen(true);
          }}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ios-blue/10">
            <Plus size={18} strokeWidth={2.6} />
          </span>
          <span className="text-[17px]">Nueva categoría</span>
        </button>
      </div>

      {/* Sincronización */}
      <h2 className="section-title">Sincronización en la nube</h2>
      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        {!sync.enabled ? (
          <SettingsRow
            icon={<Cloud size={18} />}
            color="#32ADE6"
            label="Activar sincronización cifrada"
            onClick={() =>
              isCryptoAvailable()
                ? setSyncSheetOpen(true)
                : flash('La sincronización necesita abrir la app desde su dirección https.', false)
            }
          />
        ) : (
          <>
            <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: sync.state === 'error' ? '#FF3B30' : sync.state === 'offline' ? '#8E8E93' : '#32ADE6' }}
              >
                {sync.state === 'offline' || sync.state === 'error' ? <CloudOff size={18} /> : <Cloud size={18} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px]">Sincronización activada</span>
                <span
                  className={`block text-[13px] leading-tight ${sync.state === 'error' ? 'text-ios-red' : 'text-ios-gray'}`}
                >
                  {sync.state === 'syncing'
                    ? 'Sincronizando…'
                    : sync.state === 'offline'
                      ? 'Sin conexión: se sincronizará al volver'
                      : sync.state === 'error'
                        ? sync.error
                        : formatLastSync(sync.lastSync)}
                </span>
              </span>
            </div>
            <SettingsRow
              icon={<RefreshCw size={18} className={sync.state === 'syncing' ? 'animate-spin' : ''} />}
              color="#007AFF"
              label="Sincronizar ahora"
              onClick={requestSync}
            />
            <SettingsRow icon={<CloudOff size={18} />} color="#8E8E93" label="Desactivar en este dispositivo" onClick={disableSync} />
            <SettingsRow
              icon={<Trash2 size={18} />}
              color="#FF3B30"
              label="Borrar copia de la nube"
              onClick={() => void removeCloudCopy()}
            />
          </>
        )}
      </div>
      <p className="px-4 pt-2 text-[13px] text-ios-gray">
        Tus datos siguen guardados en el móvil y la app funciona sin conexión. Con la sincronización, además se guarda
        una copia cifrada en la nube para no perder nada si cambias de móvil y para usar la app en varios dispositivos.
      </p>

      {/* Notificaciones */}
      <h2 className="section-title">Notificaciones</h2>
      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ios-red text-white">
            <Bell size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] leading-tight">Avisar el día antes de un gasto fijo</span>
            {pushSupport !== 'ok' && (
              <span className="mt-0.5 block text-[12px] leading-tight text-ios-gray">
                {pushSupport === 'needs-install'
                  ? 'Abre la app desde el icono de la pantalla de inicio (iOS 16.4 o posterior)'
                  : 'Este navegador no admite notificaciones'}
              </span>
            )}
          </span>
          <span className={pushBusy ? 'opacity-50' : ''}>
            <Toggle
              checked={pushOn}
              onChange={(v) => {
                if (pushSupport === 'ok' || !v) void togglePush(v);
              }}
              label="Avisar el día antes de un gasto fijo"
            />
          </span>
        </div>
        {pushOn && (
          <SettingsRow
            icon={<BellRing size={18} />}
            color="#FF9500"
            label="Enviar notificación de prueba"
            onClick={() => void testPush()}
          />
        )}
      </div>
      <p className="px-4 pt-2 text-[13px] text-ios-gray">
        El aviso llega la tarde anterior (entre las 19 y las 21 h). Para poder enviarlo, el nombre, importe y día de
        cobro de tus gastos fijos se guardan en el servidor de la app; el resto de tus datos no sale del móvil.
      </p>

      {/* Seguridad */}
      <h2 className="section-title">Seguridad</h2>
      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white ${
              lockEnabled ? 'bg-[#5856D6]' : 'bg-ios-red'
            }`}
          >
            {lockEnabled ? <Lock size={18} /> : <LockOpen size={18} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] leading-tight">Pedir PIN al abrir la app</span>
            {!lockEnabled && (
              <span className="block text-[12px] leading-tight text-ios-red">Desactivado: la app se abre sin protección</span>
            )}
          </span>
          <Toggle checked={lockEnabled} onChange={toggleLock} label="Pedir PIN al abrir la app" />
        </div>
        {lockEnabled && (
        <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ios-green text-white">
            {bio.icon === 'face' ? <ScanFace size={18} /> : <Fingerprint size={18} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px]">{bio.name}</span>
            {bioAvailable === false && (
              <span className="block text-[12px] leading-tight text-ios-gray">{bio.unavailable}</span>
            )}
          </span>
          <Toggle
            checked={bioOn}
            onChange={(v) => {
              if (bioAvailable || !v) void toggleBiometric(v);
            }}
            label={bio.name}
          />
        </div>
        )}
        <SettingsRow icon={<KeyRound size={18} />} color="#8E8E93" label="Cambiar PIN" onClick={() => setPinOpen(true)} />
        {lockEnabled && (
          <SettingsRow icon={<Lock size={18} />} color="#5856D6" label="Bloquear ahora" onClick={onLock} />
        )}
      </div>
      <p className="px-4 pt-2 text-[13px] text-ios-gray">
        {lockEnabled
          ? `La app se bloquea automáticamente cada vez que sales de ella. El PIN se guarda cifrado (hash) solo en este dispositivo y siempre sirve como alternativa al desbloqueo ${bio.with}.`
          : 'La app se abre directamente, sin PIN. Este ajuste es solo de este móvil (no cambia el de tu pareja). Tu PIN sigue guardado por si vuelves a activarla.'}
      </p>

      {/* Copia de seguridad */}
      <h2 className="section-title">Copia de seguridad</h2>
      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        <SettingsRow
          icon={<HardDrive size={18} />}
          color="#5856D6"
          label="Copias en este móvil"
          sub={
            lastLocal
              ? `${lastLocal.count} ${lastLocal.count === 1 ? 'guardada' : 'guardadas'} · la última ${formatAgo(lastLocal.at)}`
              : 'Se guardan solas una vez al día'
          }
          onClick={() => setBackupsOpen(true)}
        />
        <SettingsRow
          icon={<FileJson size={18} />}
          color="#007AFF"
          label="Guardar copia en Archivos (.json)"
          sub={daysSinceFile === null ? 'Aún no has guardado ninguna' : `La última ${formatAgo(lastFile!)}`}
          subClass={fileStale ? 'text-[#C93400]' : undefined}
          trailing={<Download size={18} className="text-ios-gray2" />}
          onClick={() =>
            void exportJSON(data)
              .then((saved) => {
                if (saved) flash('Copia guardada como archivo.');
                setLastFile(getLastFileExport());
              })
              .catch(() => flash('No se pudo exportar.', false))
          }
        />
        <SettingsRow
          icon={<FileSpreadsheet size={18} />}
          color="#34C759"
          label="Exportar movimientos (.csv / Excel)"
          trailing={<Download size={18} className="text-ios-gray2" />}
          onClick={() => void exportCSV(data).catch(() => flash('No se pudo exportar.', false))}
        />
        <SettingsRow
          icon={<Upload size={18} />}
          color="#FF9500"
          label="Importar / restaurar (.json)"
          onClick={() => fileInput.current?.click()}
        />
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => void handleImport(e.target.files?.[0])}
      />
      {message && (
        <p className={`px-4 pt-2 text-[14px] font-medium ${message.ok ? 'text-[#248A3D]' : 'text-ios-red'}`}>
          {message.text}
        </p>
      )}
      <p className="px-4 pt-2 text-[13px] text-ios-gray">
        Las copias del móvil se pierden si borras la app. Para tener una fuera, usa «Guardar copia en Archivos» y elige
        «En mi iPhone» (en Android, «Descargas»); te aviso en naranja si hace más de 14 días. Para recuperar una copia
        guardada como archivo, usa «Importar».
      </p>

      <div className="mt-8 flex flex-col items-center gap-1 pb-2 text-center text-[12px] text-ios-gray">
        <ShieldCheck size={20} className="text-ios-gray2" />
        <p>Mis Gastos · v1.0</p>
        <p>
          {data.transactions.length} movimientos · {data.recurring.length} gastos fijos
        </p>
        <p>Todos los datos se guardan solo en este dispositivo y funcionan sin conexión.</p>
      </div>

      <CategoryForm open={categoryFormOpen} onClose={() => setCategoryFormOpen(false)} editing={editingCategory} />
      <LocalBackupsSheet
        open={backupsOpen}
        onClose={() => {
          setBackupsOpen(false);
          void refreshBackupInfo();
        }}
        onMessage={(text, ok = true) => flash(text, ok)}
      />
      <ConfirmPinSheet
        open={confirmDisableOpen}
        title="Desactivar seguridad"
        subtitle="Para confirmar que eres tú"
        onClose={() => setConfirmDisableOpen(false)}
        onConfirmed={() => {
          setConfirmDisableOpen(false);
          onLockEnabledChange(false);
          flash('Seguridad desactivada: la app se abrirá sin pedir PIN.');
        }}
      />
      <CloudSyncSheet
        open={syncSheetOpen}
        onClose={() => setSyncSheetOpen(false)}
        onConnected={() => flash('Sincronización activada.')}
      />
      <ChangePinSheet open={pinOpen} onClose={() => setPinOpen(false)} onChanged={() => flash('PIN actualizado.')} />
    </div>
  );
}

function SettingsRow({
  icon,
  color,
  label,
  sub,
  subClass,
  onClick,
  trailing,
}: {
  icon: ReactNode;
  color: string;
  label: string;
  sub?: string;
  subClass?: string;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  return (
    <button className="list-row" onClick={onClick}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ backgroundColor: color }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px]">{label}</span>
        {sub && <span className={`block text-[13px] leading-tight ${subClass ?? 'text-ios-gray'}`}>{sub}</span>}
      </span>
      {trailing ?? <ChevronRight size={18} className="text-ios-gray2" />}
    </button>
  );
}
