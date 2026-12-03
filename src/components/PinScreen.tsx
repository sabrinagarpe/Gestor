import { Fingerprint, Lock, ScanFace } from 'lucide-react';
import { biometricTexts } from '../utils/platform';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  biometricErrorMessage,
  cancelBiometric,
  disableBiometric,
  isBiometricEnabled,
  verifyBiometric,
} from '../utils/biometric';
import { disableSyncLocal } from '../utils/cloudSync';
import { deleteAllBackups } from '../utils/localBackups';
import { clearPin, savePin, verifyPin } from '../utils/pin';
import { clearData } from '../utils/storage';
import { PinPad } from './PinPad';

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;
/** Tiempo máximo esperando a Face ID antes de mostrar el teclado del PIN */
const BIO_TIMEOUT_MS = 5000;
/** Si Face ID se rechaza antes de esto, es que iOS no dejó lanzarlo sin un toque */
const FAST_FAIL_MS = 700;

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

  // ---- Face ID / Touch ID ----
  // Con biometría activada se empieza en la fase "bio": se lanza Face ID solo y,
  // si no reconoce en BIO_TIMEOUT_MS (o el usuario cancela / falla), se pasa al PIN.
  const bioEnabled = mode === 'unlock' && isBiometricEnabled();
  const [phase, setPhase] = useState<'bio' | 'pin'>(bioEnabled ? 'bio' : 'pin');
  const [bioError, setBioError] = useState('');
  /** iOS bloqueó el intento automático (exige un toque): se muestra "Toca para usar Face ID" */
  const [needsTap, setNeedsTap] = useState(false);
  const autoTried = useRef(false);
  const attemptId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const goToPin = useCallback(() => {
    attemptId.current++; // invalida el intento en curso
    cancelBiometric(); // cierra el diálogo de Face ID para que se vea el teclado
    setPhase('pin');
  }, []);

  const startFallbackTimer = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(goToPin, BIO_TIMEOUT_MS);
  }, [goToPin]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  const tryBiometric = useCallback(async () => {
    setBioError('');
    setNeedsTap(false);
    const id = ++attemptId.current;
    const startedAt = Date.now();
    try {
      const ok = await verifyBiometric();
      if (id !== attemptId.current) return; // resultado de un intento ya sustituido
      if (ok) {
        onUnlocked();
        return;
      }
      setPhase('pin');
    } catch (err) {
      if (id !== attemptId.current) return;
      const msg = biometricErrorMessage(err);
      // Un rechazo inmediato suele ser iOS pidiendo un toque, no un fallo de reconocimiento
      if (msg === null && Date.now() - startedAt < FAST_FAIL_MS) {
        setNeedsTap(true);
        return;
      }
      setBioError(msg ?? '');
      setPhase('pin');
    }
  }, [onUnlocked]);

  // Intento automático una vez por bloqueo, en cuanto la app está visible
  useEffect(() => {
    if (!bioEnabled) return;
    const attempt = () => {
      if (autoTried.current || document.visibilityState !== 'visible') return;
      autoTried.current = true;
      startFallbackTimer();
      void tryBiometric();
    };
    attempt();
    document.addEventListener('visibilitychange', attempt);
    return () => {
      document.removeEventListener('visibilitychange', attempt);
      autoTried.current = false; // (modo estricto de React en desarrollo re-ejecuta el efecto)
    };
  }, [bioEnabled, tryBiometric, startFallbackTimer]);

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

  const handleForgot = async () => {
    const ok = window.confirm(
      'Si has olvidado el PIN, la única forma de volver a entrar es BORRAR TODOS LOS DATOS de la app en este dispositivo, incluidas las copias guardadas en el móvil.\n\nSi tenías activada la sincronización en la nube, o guardaste una copia en Archivos, podrás recuperarlos después.\n\n¿Quieres borrar todo y empezar de cero?',
    );
    if (!ok) return;
    clearData();
    clearPin();
    disableBiometric();
    disableSyncLocal(); // la copia de la nube no se toca; se puede reconectar con su contraseña
    await deleteAllBackups(); // si no, se podrían restaurar sin conocer el PIN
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

  const bio = biometricTexts();
  const BioIcon = bio.icon === 'face' ? ScanFace : Fingerprint;

  const shell =
    'pt-safe pb-safe fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] px-6';

  if (phase === 'bio') {
    return (
      <div className={shell}>
        <button
          onClick={() => {
            startFallbackTimer();
            void tryBiometric();
          }}
          className="flex flex-col items-center text-white"
          aria-label={bio.use}
        >
          <span
            className={`flex h-28 w-28 items-center justify-center rounded-[32px] bg-white/20 ${
              needsTap ? '' : 'animate-pulse'
            }`}
          >
            <BioIcon size={64} strokeWidth={1.6} />
          </span>
          <span className="mt-6 text-[22px] font-semibold">Mis Gastos está bloqueada</span>
          <span className="mt-1 text-[15px] text-white/80">{needsTap ? bio.tapToUnlock : bio.unlocking}</span>
        </button>
        <button onClick={goToPin} className="mt-10 h-11 px-4 text-[15px] text-white/85">
          Usar PIN
        </button>
      </div>
    );
  }

  return (
    <div className={shell}>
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
      {bioEnabled && (
        <button
          onClick={() => void tryBiometric()}
          className="mt-6 flex h-12 items-center gap-2 rounded-full bg-white/20 px-5 text-[16px] font-semibold text-white active:bg-white/35"
        >
          <BioIcon size={22} /> {bio.use}
        </button>
      )}
      {bioError && <p className="mt-2 max-w-xs text-center text-[13px] text-white/85">{bioError}</p>}
      {mode === 'unlock' && (
        <button onClick={() => void handleForgot()} className={`${bioEnabled ? 'mt-3' : 'mt-8'} h-11 px-4 text-[15px] text-white/85`}>
          ¿Has olvidado el PIN?
        </button>
      )}
    </div>
  );
}
