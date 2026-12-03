import { useState } from 'react';
import { verifyPin } from '../utils/pin';
import { PinPad } from './PinPad';
import { Sheet } from './Sheet';

interface Props {
  open: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
  /** Se llama solo si el PIN es correcto */
  onConfirmed: () => void;
}

/** Pide el PIN actual antes de una acción sensible (p. ej. desactivar la seguridad) */
export function ConfirmPinSheet({ open, title, subtitle, onClose, onConfirmed }: Props) {
  const [error, setError] = useState('');

  const close = () => {
    setError('');
    onClose();
  };

  return (
    <Sheet open={open} title={title} onClose={close}>
      <div className="py-6">
        <PinPad
          title="Introduce tu PIN"
          subtitle={error || subtitle}
          onComplete={(pin) => {
            if (!verifyPin(pin)) {
              setError('PIN incorrecto');
              return false;
            }
            setError('');
            onConfirmed();
            return true;
          }}
        />
      </div>
    </Sheet>
  );
}
