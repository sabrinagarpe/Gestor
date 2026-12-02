import { useEffect, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Acción opcional en la esquina derecha (p. ej. "Guardar") */
  action?: { label: string; onClick: () => void; disabled?: boolean };
}

/** Hoja modal inferior estilo iOS */
export function Sheet({ open, title, onClose, children, action }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="animate-fade-in absolute inset-0 bg-black/35" onClick={onClose} />
      <div className="animate-slide-up relative flex max-h-[94dvh] w-full max-w-lg flex-col rounded-t-[28px] bg-ios-bg shadow-2xl">
        <div className="flex justify-center pt-2">
          <div className="h-1.5 w-10 rounded-full bg-ios-gray2/60" />
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center px-2 pb-1">
          <button onClick={onClose} className="h-11 justify-self-start px-3 text-[17px] text-ios-blue">
            Cancelar
          </button>
          <h2 className="truncate text-[17px] font-semibold">{title}</h2>
          {action ? (
            <button
              onClick={action.onClick}
              disabled={action.disabled}
              className="h-11 justify-self-end px-3 text-[17px] font-semibold text-ios-blue disabled:opacity-40"
            >
              {action.label}
            </button>
          ) : (
            <span />
          )}
        </div>
        <div className="pb-sheet overflow-y-auto overscroll-contain px-4 pt-2">{children}</div>
      </div>
    </div>
  );
}
