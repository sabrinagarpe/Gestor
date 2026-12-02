import { Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clearPin, savePin, verifyPin } from '../utils/pin';
import { clearData } from '../utils/storage';
import { PinPad } from './PinPad';

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

interface Props {
  mode: 'setup' | 'unlock';
  onUnlocked: () => void;
  onPinCreated: () => void;
}

export function PinScreen({ mode, onUnlocked, onPinCreated }: Props) {
  // Configuración inicial
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [setupError, setSetupError] = useState('');

  // Desbloqueo
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!lockedUntil) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= lockedUntil) {
        setLockedUntil(null);
        setAttempts(0);
      }
    }, 500);
    return () => clearInterval(id);
  }, [lockedUntil]);

  const remaining = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;

  const handleUnlock = (pin: string) => {
    if (verifyPin(pin)) {
      onUnlocked();
      return true;
    }
    const next = attempts + 1;
    setAttempts(next);
    if (next >= MAX_ATTEMPTS) {
      const until = Date.now() + LOCKOUT_SECONDS * 1000;
      setNow(Date.now());
      setLockedUntil(until);
    }
    return false;
  };

  const handleSetup = (pin: string) => {
    if (firstPin === null) {
      setFirstPin(pin);
      setSetupError('');
      return true;
    }
    if (pin === firstPin) {
      savePin(pin);
      onPinCreated();
      onUnlocked();
      return true;
    }
    setFirstPin(null);
    setSetupError('Los PIN no coinciden. Vuelve a empezar.');
    return false;
  };

  const handleForgot = () => {
    const ok = window.confirm(
      'Si has olvidado el PIN, la única forma de volver a entrar es BORRAR TODOS LOS DATOS de la app en este dispositivo.\n\n¿Quieres borrar todo y empezar de cero?',
    );
    if (!ok) return;
    clearData();
    clearPin();
    window.location.reload();
  };

  let title: string;
  let subtitle: string;
  let onComplete: (pin: string) => boolean;
  let key: string;

  if (mode === 'setup') {
    title = firstPin === null ? 'Crea tu PIN' : 'Confirma tu PIN';
    subtitle =
      setupError || (firstPin === null ? 'Elige 4 dígitos para proteger tus datos' : 'Vuelve a introducir los 4 dígitos');
    onComplete = handleSetup;
    key = firstPin === null ? 'setup-1' : 'setup-2';
  } else {
    title = 'Introduce tu PIN';
    subtitle = lockedUntil
      ? `Demasiados intentos. Espera ${remaining} s`
      : attempts > 0
        ? `PIN incorrecto · ${MAX_ATTEMPTS - attempts} intento${MAX_ATTEMPTS - attempts === 1 ? '' : 's'} restante${MAX_ATTEMPTS - attempts === 1 ? '' : 's'}`
        : 'Mis Gastos está bloqueada';
    onComplete = handleUnlock;
    key = 'unlock';
  }

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] px-6">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-white/20 text-white">
        <Lock size={26} />
      </div>
      <PinPad
        key={key}
        title={title}
        subtitle={subtitle}
        onComplete={onComplete}
        disabled={lockedUntil !== null}
        tone="dark"
      />
      {mode === 'unlock' && (
        <button onClick={handleForgot} className="mt-8 h-11 px-4 text-[15px] text-white/85">
          ¿Has olvidado el PIN?
        </button>
      )}
    </div>
  );
}
