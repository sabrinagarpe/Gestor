import { useState } from 'react';
import { savePin, verifyPin } from '../utils/pin';
import { PinPad } from './PinPad';
import { Sheet } from './Sheet';

type Step = 'current' | 'new' | 'confirm';

interface Props {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function ChangePinSheet({ open, onClose, onChanged }: Props) {
  const [step, setStep] = useState<Step>('current');
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState('');

  const close = () => {
    setStep('current');
    setNewPin('');
    setError('');
    onClose();
  };

  const handle = (pin: string): boolean => {
    if (step === 'current') {
      if (!verifyPin(pin)) {
        setError('PIN incorrecto');
        return false;
      }
      setError('');
      setStep('new');
      return true;
    }
    if (step === 'new') {
      setNewPin(pin);
      setStep('confirm');
      return true;
    }
    if (pin !== newPin) {
      setError('No coinciden. Introduce el nuevo PIN otra vez.');
      setNewPin('');
      setStep('new');
      return false;
    }
    savePin(pin);
    onChanged();
    close();
    return true;
  };

  const titles: Record<Step, string> = {
    current: 'Introduce tu PIN actual',
    new: 'Nuevo PIN',
    confirm: 'Confirma el nuevo PIN',
  };

  return (
    <Sheet open={open} title="Cambiar PIN" onClose={close}>
      <div className="py-6">
        <PinPad key={step} title={titles[step]} subtitle={error} onComplete={handle} />
      </div>
    </Sheet>
  );
}
