import { Delete } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const PIN_LENGTH = 4;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;
const LETTERS: Record<string, string> = {
  '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ',
};

interface PinPadProps {
  title: string;
  subtitle?: string;
  /** Devuelve false si el PIN es incorrecto (se anima el error y se limpia) */
  onComplete: (pin: string) => boolean;
  disabled?: boolean;
  /** "dark" para usarlo sobre fondo de color (pantalla de bloqueo) */
  tone?: 'light' | 'dark';
}

/** Teclado numérico estilo iOS con 4 indicadores */
export function PinPad({ title, subtitle, onComplete, disabled = false, tone = 'light' }: PinPadProps) {
  const [digits, setDigitsState] = useState('');
  const [shake, setShake] = useState(false);
  const digitsRef = useRef('');
  const busy = useRef(false);

  const setDigits = (value: string) => {
    digitsRef.current = value;
    setDigitsState(value);
  };

  const press = useCallback(
    (key: string) => {
      if (disabled || busy.current) return;
      const current = digitsRef.current;
      if (key === 'del') {
        setDigits(current.slice(0, -1));
        return;
      }
      if (current.length >= PIN_LENGTH) return;
      const next = current + key;
      setDigits(next);
      if (next.length < PIN_LENGTH) return;

      busy.current = true;
      // pequeña pausa para que se vea el 4.º punto relleno
      setTimeout(() => {
        const ok = onComplete(next);
        if (ok) {
          setDigits('');
          busy.current = false;
          return;
        }
        navigator.vibrate?.(200);
        setShake(true);
        setTimeout(() => {
          setShake(false);
          setDigits('');
          busy.current = false;
        }, 450);
      }, 120);
    },
    [disabled, onComplete],
  );

  // Soporte de teclado físico (escritorio)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  const dark = tone === 'dark';

  return (
    <div className="flex w-full flex-col items-center">
      <h2 className={`text-center text-[22px] font-semibold ${dark ? 'text-white' : 'text-ios-label'}`}>{title}</h2>
      <p className={`mt-1 min-h-[20px] text-center text-[15px] ${dark ? 'text-white/75' : 'text-ios-gray'}`}>
        {subtitle}
      </p>

      <div className={`my-8 flex gap-5 ${shake ? 'animate-shake' : ''}`} aria-label={`${digits.length} de 4 dígitos`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span
            key={i}
            className={`h-[14px] w-[14px] rounded-full border-[1.5px] transition-colors ${
              dark ? 'border-white' : 'border-ios-label'
            } ${i < digits.length ? (dark ? 'bg-white' : 'bg-ios-label') : 'bg-transparent'}`}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-x-6 gap-y-4">
        {KEYS.map((k, i) => {
          if (k === '') return <span key={i} />;
          if (k === 'del') {
            return (
              <button
                key={i}
                onClick={() => press('del')}
                disabled={disabled}
                aria-label="Borrar"
                className={`flex h-[78px] w-[78px] items-center justify-center rounded-full ${
                  dark ? 'text-white active:bg-white/20' : 'text-ios-label active:bg-black/5'
                } ${digits.length === 0 ? 'invisible' : ''}`}
              >
                <Delete size={28} />
              </button>
            );
          }
          return (
            <button
              key={i}
              onClick={() => press(k)}
              disabled={disabled}
              className={`flex h-[78px] w-[78px] flex-col items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
                dark ? 'bg-white/20 text-white active:bg-white/45' : 'bg-white text-ios-label shadow-sm active:bg-ios-gray5'
              }`}
            >
              <span className="text-[32px] font-normal leading-none">{k}</span>
              <span className={`mt-0.5 h-3 text-[10px] font-semibold tracking-[0.2em] ${dark ? 'text-white/80' : 'text-ios-gray'}`}>
                {LETTERS[k] ?? ''}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
