import { Check, ChevronDown, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import type { Account } from '../types';
import { scopeToAccount } from '../utils/accounts';
import { computeMonthSummary } from '../utils/budget';
import { currentYearMonth } from '../utils/date';
import { MAIN_ACCOUNT_ID } from '../utils/defaults';
import { formatEUR } from '../utils/format';
import { COLOR_PALETTE } from '../utils/icons';
import { Sheet } from './Sheet';

/** Icono redondo de una cuenta, con su color */
export function AccountDot({ account, size = 32 }: { account: Pick<Account, 'color'>; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full text-white"
      style={{ width: size, height: size, backgroundColor: account.color }}
    >
      <Wallet size={Math.round(size * 0.55)} strokeWidth={2.2} />
    </span>
  );
}

type FormState = { editing: Account | null } | null;

/**
 * Desplegable de cuentas. `variant="card"` es el grande de la pestaña Cuentas;
 * `variant="pill"` es el pequeño de Fijos e Historial (solo aparece si hay más de una cuenta).
 */
export function AccountSwitcher({ variant }: { variant: 'card' | 'pill' }) {
  const { accounts, activeAccount } = useAppData();
  const [listOpen, setListOpen] = useState(false);
  const [form, setForm] = useState<FormState>(null);

  if (variant === 'pill' && accounts.length < 2) return null;

  const openForm = (editing: Account | null) => {
    setListOpen(false);
    setForm({ editing });
  };

  return (
    <>
      {variant === 'card' ? (
        <button
          onClick={() => setListOpen(true)}
          className="card flex w-full items-center gap-3 px-4 py-3 text-left transition active:bg-ios-gray6"
          aria-haspopup="dialog"
        >
          <AccountDot account={activeAccount} size={36} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[19px] font-semibold leading-tight">{activeAccount.name}</span>
            <span className="block text-[13px] text-ios-gray">
              {accounts.length > 1 ? `${accounts.length} cuentas · toca para cambiar` : 'Toca para añadir más cuentas'}
            </span>
          </span>
          <ChevronDown size={22} className="shrink-0 text-ios-gray" />
        </button>
      ) : (
        <button
          onClick={() => setListOpen(true)}
          className="mb-1.5 flex min-w-0 max-w-[150px] items-center gap-1.5 rounded-full bg-white py-1.5 pl-1.5 pr-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.06)] active:bg-ios-gray6"
          aria-haspopup="dialog"
          aria-label={`Cuenta: ${activeAccount.name}. Cambiar de cuenta`}
        >
          <AccountDot account={activeAccount} size={22} />
          <span className="truncate text-[14px] font-medium">{activeAccount.name}</span>
          <ChevronDown size={16} className="shrink-0 text-ios-gray" />
        </button>
      )}

      <Sheet open={listOpen} title="Cuentas" onClose={() => setListOpen(false)}>
        <AccountList onPicked={() => setListOpen(false)} onEdit={openForm} />
      </Sheet>

      {form && (
        <Sheet open title={form.editing ? 'Editar cuenta' : 'Nueva cuenta'} onClose={() => setForm(null)}>
          <AccountForm key={form.editing?.id ?? 'new'} editing={form.editing} onClose={() => setForm(null)} />
        </Sheet>
      )}
    </>
  );
}

function AccountList({ onPicked, onEdit }: { onPicked: () => void; onEdit: (a: Account | null) => void }) {
  const { data, accounts, activeAccount, setActiveAccount } = useAppData();

  // Saldo actual de cada cuenta (lo mismo que muestra la pestaña Cuentas en el mes en curso)
  const balances = useMemo(() => {
    const ym = currentYearMonth();
    return new Map(accounts.map((a) => [a.id, computeMonthSummary(scopeToAccount(data, a.id), ym).currentBalance]));
  }, [data, accounts]);

  return (
    <div className="space-y-4">
      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        {accounts.map((a) => {
          const selected = a.id === activeAccount.id;
          const balance = balances.get(a.id) ?? 0;
          return (
            <div key={a.id} className="flex items-center">
              <button
                onClick={() => {
                  setActiveAccount(a.id);
                  onPicked();
                }}
                className="list-row min-w-0 flex-1"
                aria-pressed={selected}
              >
                <AccountDot account={a} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px]">{a.name}</span>
                  <span className={`tabular block text-[13px] ${balance < 0 ? 'text-ios-red' : 'text-ios-gray'}`}>
                    Saldo actual {formatEUR(balance)}
                  </span>
                </span>
                {selected && <Check size={20} strokeWidth={2.6} className="shrink-0 text-ios-blue" />}
              </button>
              <button
                onClick={() => onEdit(a)}
                className="flex h-[52px] w-12 shrink-0 items-center justify-center text-ios-gray active:text-ios-blue"
                aria-label={`Editar ${a.name}`}
              >
                <Pencil size={18} />
              </button>
            </div>
          );
        })}
        <button onClick={() => onEdit(null)} className="list-row text-ios-blue">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ios-blue/10">
            <Plus size={18} strokeWidth={2.6} />
          </span>
          <span className="text-[17px]">Nueva cuenta</span>
        </button>
      </div>
      <p className="px-1 text-[13px] leading-snug text-ios-gray">
        Cada cuenta tiene sus propios movimientos, fijos y saldo. Las categorías son comunes a todas. Lo que apuntes se
        guarda en la cuenta que tengas elegida.
      </p>
    </div>
  );
}

function AccountForm({ editing, onClose }: { editing: Account | null; onClose: () => void }) {
  const { data, accounts, addAccount, updateAccount, deleteAccount, setActiveAccount } = useAppData();
  const [name, setName] = useState(editing?.name ?? '');
  const [color, setColor] = useState(editing?.color ?? COLOR_PALETTE[4]);
  const [error, setError] = useState('');

  const isMain = editing?.id === MAIN_ACCOUNT_ID;

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Escribe un nombre.');
    const duplicate = accounts.some((a) => a.id !== editing?.id && a.name.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) return setError('Ya existe una cuenta con ese nombre.');
    if (editing) updateAccount({ ...editing, name: trimmed, color });
    else setActiveAccount(addAccount({ name: trimmed, color }));
    onClose();
  };

  const remove = () => {
    if (!editing || isMain) return;
    const tx = data.transactions.filter((t) => t.accountId === editing.id).length;
    const rec = data.recurring.filter((r) => r.accountId === editing.id).length;
    const detail =
      tx + rec > 0
        ? `Se borrarán también sus ${tx} ${tx === 1 ? 'movimiento' : 'movimientos'} y ${rec} ${rec === 1 ? 'fijo' : 'fijos'}, en todos los dispositivos sincronizados.`
        : 'La cuenta está vacía.';
    if (window.confirm(`¿Eliminar la cuenta "${editing.name}"?\n\n${detail} No se puede deshacer.`)) {
      deleteAccount(editing.id);
      onClose();
    }
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-col items-center gap-2 py-5">
        <AccountDot account={{ color }} size={64} />
        <span className="text-[17px] font-semibold">{name.trim() || 'Nombre de la cuenta'}</span>
      </div>

      <div className="card overflow-hidden">
        <input
          placeholder="Nombre (p. ej. Ahorro, Casa, Viajes)"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          maxLength={24}
          className="h-[52px] w-full bg-transparent px-4 outline-none placeholder:text-ios-gray2"
        />
      </div>

      <div className="card p-4">
        <p className="mb-3 text-[13px] font-medium uppercase tracking-wide text-ios-gray">Color</p>
        <div className="grid grid-cols-8 gap-2.5">
          {COLOR_PALETTE.map((c) => {
            const selected = c.toUpperCase() === color.toUpperCase();
            return (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
                className="flex aspect-square items-center justify-center rounded-full text-white"
                style={{ backgroundColor: c, boxShadow: selected ? `0 0 0 3px #fff, 0 0 0 5px ${c}` : 'none' }}
              >
                {selected && <Check size={16} strokeWidth={3} />}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="text-center text-[15px] text-ios-red">{error}</p>}

      <button onClick={save} className="btn-primary">
        {editing ? 'Guardar cambios' : 'Crear cuenta'}
      </button>
      {editing && !isMain && (
        <button onClick={remove} className="btn-danger">
          <Trash2 size={19} /> Eliminar cuenta
        </button>
      )}
      {isMain && (
        <p className="px-1 text-center text-[13px] text-ios-gray">La cuenta principal no se puede eliminar.</p>
      )}
    </div>
  );
}
