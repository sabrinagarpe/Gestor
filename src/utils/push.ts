import type { AppData, PushScheduleItem } from '../types';
import { accountOf, getAccounts } from './accounts';
import { anchorMonth, FREQUENCY_MONTHS } from './budget';
import { MAIN_ACCOUNT_ID } from './defaults';
import { isAppleMobile, notificationSettingsHint } from './platform';

/**
 * Notificaciones push de gastos fijos (iOS 16.4+ con la app añadida a la pantalla de inicio).
 * El servidor (/api/push) guarda la suscripción y los gastos fijos y avisa la tarde anterior.
 */

const DEVICE_KEY = 'gestor.push.device.v1';
const ENABLED_KEY = 'gestor.push.enabled.v1';
const API = '/api/push';

export type PushSupport = 'ok' | 'needs-install' | 'unsupported';

const isIOS = isAppleMobile;

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function getPushSupport(): PushSupport {
  const capable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && (!isStandalone() || !capable)) return 'needs-install';
  return capable ? 'ok' : 'unsupported';
}

export function isPushEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id || !/^[a-f0-9]{32}$/.test(id)) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function base64UrlToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function buildSchedule(data: AppData): PushScheduleItem[] {
  // Los fijos de otras cuentas llevan delante el nombre de la cuenta, para saber de cuál es el cargo
  const accountName = new Map(getAccounts(data).map((a) => [a.id, a.name]));
  const label = (r: (typeof data.recurring)[number]) => {
    const id = accountOf(r);
    return id === MAIN_ACCOUNT_ID ? r.name : `${accountName.get(id) ?? 'Otra cuenta'} · ${r.name}`;
  };
  // Solo se avisa de los gastos fijos (no de los ingresos fijos)
  return data.recurring
    .filter((r) => r.kind !== 'income')
    .map((r) => ({
      name: label(r),
      amount: r.amount,
      day: r.day,
      month: r.frequency === 'monthly' ? null : anchorMonth(r),
      period: FREQUENCY_MONTHS[r.frequency],
      startMonth: r.startMonth,
      endMonth: r.endMonth ?? null,
      ...(r.variableAmount ? { approx: true, actualAmounts: r.actualAmounts ?? {} } : {}),
    }));
}

async function post(body: Record<string, unknown>): Promise<void> {
  let res: Response;
  try {
    res = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId: deviceId(), ...body }),
    });
  } catch {
    throw new Error('Sin conexión con el servidor de notificaciones.');
  }
  if (res.ok) return;
  const err = ((await res.json().catch(() => ({}))) as { error?: string }).error;
  if (err === 'not-configured') throw new Error('El servidor de notificaciones aún no está configurado en Vercel.');
  if (err === 'not-subscribed' || err === 'gone') {
    localStorage.removeItem(ENABLED_KEY);
    throw new Error('La suscripción ha caducado. Vuelve a activar las notificaciones.');
  }
  throw new Error('Error del servidor de notificaciones.');
}

async function subscribeOnServer(sub: PushSubscription, data: AppData): Promise<void> {
  await post({
    action: 'subscribe',
    subscription: sub.toJSON(),
    schedule: buildSchedule(data),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

/** Debe llamarse desde un toque del usuario (iOS lo exige para pedir permiso) */
export async function enablePush(data: AppData): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(`Permiso denegado. ${notificationSettingsHint()}`);
  }

  let publicKey: string;
  try {
    const res = await fetch(API);
    if (!res.ok) throw new Error();
    publicKey = ((await res.json()) as { publicKey: string }).publicKey;
  } catch {
    throw new Error('El servidor de notificaciones aún no está configurado en Vercel.');
  }

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(publicKey),
    });
  }
  await subscribeOnServer(sub, data);
  localStorage.setItem(ENABLED_KEY, '1');
}

export async function disablePush(): Promise<void> {
  localStorage.removeItem(ENABLED_KEY);
  try {
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe();
  } catch {
    /* ignorar */
  }
  await post({ action: 'unsubscribe' }).catch(() => undefined);
}

/** Envía al servidor la lista actualizada de gastos fijos */
export async function syncPush(data: AppData): Promise<void> {
  if (!isPushEnabled() || !('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) {
    localStorage.removeItem(ENABLED_KEY);
    return;
  }
  await subscribeOnServer(sub, data);
}

export async function sendTestPush(): Promise<void> {
  await post({ action: 'test' });
}
