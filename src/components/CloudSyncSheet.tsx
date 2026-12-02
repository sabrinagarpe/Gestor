import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { MIN_PASSWORD_LENGTH } from '../utils/cloudCrypto';
import { connectSync, requestSync } from '../utils/cloudSync';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';

interface Props {
  open: boolean;
  onClose: () => void;
  onConnected: () => void;
}

type Mode = 'create' | 'connect';

export function CloudSyncSheet({ open, onClose, onConnected }: Props) {
  return open ? (
    <Sheet open title="Sincronización" onClose={onClose}>
      <Body onClose={onClose} onConnected={onConnected} />
    </Sheet>
  ) : null;
}

function Body({ onClose, onConnected }: { onClose: () => void; onConnected: () => void }) {
  const [mode, setMode] = useState<Mode>('create');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (password.length < MIN_PASSWORD_LENGTH) {
      return setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
    }
    if (mode === 'create' && password !== confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      await connectSync(password, mode);
      requestSync();
      onConnected();
      onClose();
    } catch (err) {
      setError((err as Error).message || 'No se pudo activar la sincronización.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card flex gap-3 p-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ios-blue/10 text-ios-blue">
          <Lock size={18} />
        </span>
        <p className="text-[14px] leading-snug text-ios-label/80">
          Tus datos se cifran en el móvil con esta contraseña antes de subirse. El servidor no puede leerlos.{' '}
          <strong>Si la olvidas, la copia de la nube no se puede recuperar.</strong> Usa una frase fácil de recordar
          (mín. {MIN_PASSWORD_LENGTH} caracteres) y distinta de tu PIN.
        </p>
      </div>

      <SegmentedControl<Mode>
        options={[
          { value: 'create', label: 'Primera vez' },
          { value: 'connect', label: 'Ya la uso en otro' },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError('');
        }}
      />

      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        <div className="flex items-center">
          <input
            type={show ? 'text' : 'password'}
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
            placeholder="Contraseña de sincronización"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-[52px] w-full bg-transparent px-4 outline-none placeholder:text-ios-gray2"
          />
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="flex h-[52px] w-12 shrink-0 items-center justify-center text-ios-gray"
            aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {show ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
        {mode === 'create' && (
          <input
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Repite la contraseña"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="h-[52px] w-full bg-transparent px-4 outline-none placeholder:text-ios-gray2"
          />
        )}
      </div>

      <p className="px-1 text-[13px] leading-snug text-ios-gray">
        {mode === 'create'
          ? 'Se creará tu copia en la nube con los datos de este dispositivo.'
          : 'Escribe la misma contraseña que pusiste en el otro dispositivo. Los datos de ambos se combinarán.'}
      </p>

      {error && <p className="text-center text-[15px] text-ios-red">{error}</p>}

      <button onClick={() => void submit()} disabled={busy || !password} className="btn-primary">
        {busy ? 'Comprobando…' : mode === 'create' ? 'Activar sincronización' : 'Conectar'}
      </button>
    </div>
  );
}
