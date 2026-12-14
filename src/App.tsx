import { useEffect, useState } from 'react';
import { CalendarScreen } from './components/CalendarScreen';
import { HistoryScreen } from './components/HistoryScreen';
import { PinScreen } from './components/PinScreen';
import { PullToRefresh } from './components/PullToRefresh';
import { SettingsScreen } from './components/SettingsScreen';
import { SummaryScreen } from './components/SummaryScreen';
import { TabBar } from './components/TabBar';
import { TransactionForm } from './components/TransactionForm';
import { useAppData } from './hooks/useAppData';
import { useAutoBackup } from './hooks/useAutoBackup';
import { useCloudSync } from './hooks/useCloudSync';
import { useLock } from './hooks/useLock';
import { usePushSync } from './hooks/usePushSync';
import type { TabId, Transaction, YearMonth } from './types';
import { currentYearMonth, sameYearMonth, todayISO, toISODate } from './utils/date';

export default function App() {
  const { pinConfigured, locked, unlock, lock, markPinConfigured, lockEnabled, setLockEnabled } = useLock();
  const { data } = useAppData();
  usePushSync(data);
  const [tab, setTab] = useState<TabId>('summary');
  const [month, setMonth] = useState<YearMonth>(() => currentYearMonth());
  const [formOpen, setFormOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Al cambiar de pestaña, volver arriba
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);

  // Hasta el primer desbloqueo no se monta nada con datos financieros
  const [unlockedOnce, setUnlockedOnce] = useState(false);
  useEffect(() => {
    if (!locked) setUnlockedOnce(true);
  }, [locked]);

  const showPin = !pinConfigured || locked;
  // Sincronización con la nube (solo con la app desbloqueada)
  useCloudSync(!showPin);
  // Copia de seguridad automática dentro del móvil
  useAutoBackup(data, !showPin);
  const pinScreen = (
    <PinScreen
      mode={pinConfigured ? 'unlock' : 'setup'}
      onUnlocked={unlock}
      onPinCreated={() => markPinConfigured(true)}
    />
  );

  if (!unlockedOnce && showPin) return pinScreen;

  // Fecha por defecto del nuevo movimiento: hoy si se ve el mes actual; si no, día 1 del mes visto
  const defaultDate = sameYearMonth(month, currentYearMonth())
    ? todayISO()
    : toISODate(new Date(month.year, month.month, 1));

  const openNew = () => {
    setEditingTx(null);
    setFormOpen(true);
  };

  return (
    <>
    {showPin && pinScreen}
    {/* Al volver a bloquear, la app se oculta (display:none) pero conserva su estado */}
    <div className={`min-h-[100dvh] bg-ios-bg ${showPin ? 'hidden' : ''}`} aria-hidden={showPin}>
      <main className="pt-safe pb-tabbar mx-auto max-w-lg px-4">
        {tab === 'summary' && (
          <SummaryScreen
            month={month}
            onMonthChange={setMonth}
            onAdd={openNew}
            onEdit={(tx) => {
              setEditingTx(tx);
              setFormOpen(true);
            }}
          />
        )}
        {tab === 'calendar' && <CalendarScreen month={month} onMonthChange={setMonth} />}
        {tab === 'history' && (
          <HistoryScreen
            month={month}
            onMonthChange={setMonth}
            onEdit={(t) => {
              setEditingTx(t);
              setFormOpen(true);
            }}
          />
        )}
        {tab === 'settings' && (
          <SettingsScreen onLock={lock} lockEnabled={lockEnabled} onLockEnabledChange={setLockEnabled} />
        )}
      </main>

      <PullToRefresh active={!showPin} />

      <TabBar active={tab} onChange={setTab} onAdd={openNew} />

      <TransactionForm open={formOpen} onClose={() => setFormOpen(false)} editing={editingTx} defaultDate={defaultDate} />
    </div>
    </>
  );
}
