/**
 * Función serverless de Vercel para las notificaciones push de gastos fijos.
 *
 *  GET  /api/push                        → clave pública VAPID (para suscribirse)
 *  GET  /api/push  + Authorization cron  → (Vercel Cron, 1 vez al día) avisa de los cobros de mañana
 *  POST /api/push  { action: 'subscribe' | 'unsubscribe' | 'test', deviceId, ... }
 *
 * Variables de entorno: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET,
 * KV_REST_API_URL + KV_REST_API_TOKEN (o UPSTASH_REDIS_REST_URL + _TOKEN),
 * VAPID_SUBJECT (opcional, mailto: o https:).
 */
import { Redis } from '@upstash/redis';
import { sendNotification, setVapidDetails, type PushSubscription } from 'web-push';
import type { PushScheduleItem } from '../src/types/index';

interface Device {
  subscription: PushSubscription;
  schedule: PushScheduleItem[];
  tz: string;
  updatedAt: number;
}

interface Store {
  get(id: string): Promise<Device | null>;
  set(id: string, device: Device): Promise<void>;
  del(id: string): Promise<void>;
  ids(): Promise<string[]>;
}

const DEFAULT_TZ = 'Europe/Madrid';
const SET_KEY = 'mg:devices';
const devKey = (id: string) => `mg:dev:${id}`;

// ---------------------------------------------------------------- almacenamiento

function createStore(): Store | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    const redis = new Redis({ url, token });
    return {
      get: (id) => redis.get<Device>(devKey(id)),
      set: async (id, d) => {
        await redis.set(devKey(id), d);
        await redis.sadd(SET_KEY, id);
      },
      del: async (id) => {
        await redis.del(devKey(id));
        await redis.srem(SET_KEY, id);
      },
      ids: () => redis.smembers(SET_KEY),
    };
  }
  // Solo para pruebas locales
  if (process.env.PUSH_MEMORY_STORE === '1') {
    const g = globalThis as unknown as { __pushMem?: Map<string, Device> };
    const mem = (g.__pushMem ??= new Map());
    return {
      get: async (id) => mem.get(id) ?? null,
      set: async (id, d) => void mem.set(id, d),
      del: async (id) => void mem.delete(id),
      ids: async () => [...mem.keys()],
    };
  }
  return null;
}

function configureVapid(): boolean {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const subject = process.env.VAPID_SUBJECT ?? (host ? `https://${host}` : 'https://mis-gastos.vercel.app');
  setVapidDetails(subject, publicKey, privateKey);
  return true;
}

// ---------------------------------------------------------------- lógica de fechas

const pad = (n: number) => String(n).padStart(2, '0');

/** Fecha de mañana (año, mes 1-12, día) en la zona horaria del dispositivo */
export function tomorrowIn(tz: string, now = new Date()): { y: number; m: number; d: number } {
  let today: string;
  try {
    today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    today = new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  }
  const [y, m, d] = today.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** Gastos fijos que se cobran en la fecha dada (misma regla que la app) */
export function dueItems(schedule: PushScheduleItem[], date: { y: number; m: number; d: number }): PushScheduleItem[] {
  const key = `${date.y}-${pad(date.m)}`;
  const daysInMonth = new Date(Date.UTC(date.y, date.m, 0)).getUTCDate();
  return schedule
    .filter((s) => {
      // Cada cuántos meses (versiones antiguas: mensual si no hay mes, anual si lo hay)
      const period = s.period ?? (s.month === null ? 1 : 12);
      const inCycle = period === 1 || s.month === null || (((date.m - s.month) % period) + period) % period === 0;
      const ended = !!s.endMonth && key > s.endMonth;
      // Quitado solo ese mes
      const skipped = !!s.skip?.includes(key);
      return key >= s.startMonth && !ended && !skipped && inCycle && Math.min(s.day, daysInMonth) === date.d;
    })
    .map((s) => {
      // Importe variable: el real de ese mes si ya se apuntó; si no, el aproximado
      const actual = s.actualAmounts?.[key];
      return actual === undefined ? s : { ...s, amount: actual, approx: false };
    });
}

const money = (i: PushScheduleItem) => `${i.approx ? '≈ ' : ''}${formatEUR(i.amount)}`;

function formatEUR(n: number): string {
  const [i, dec] = Math.abs(n).toFixed(2).split('.');
  return `${n < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec} €`;
}

export function buildMessage(items: PushScheduleItem[]): { title: string; body: string } {
  if (items.length === 1) {
    return { title: `Mañana se cobra: ${items[0].name}`, body: `${money(items[0])} · gasto fijo programado` };
  }
  const total = items.reduce((s, i) => s + i.amount, 0);
  const anyApprox = items.some((i) => i.approx);
  return {
    title: `Mañana tienes ${items.length} cobros (${anyApprox ? '≈ ' : ''}${formatEUR(total)})`,
    body: items.map((i) => `${i.name}: ${money(i)}`).join(' · '),
  };
}

// ---------------------------------------------------------------- envío

async function push(
  store: Store,
  id: string,
  device: Device,
  payload: { title: string; body: string; tag?: string },
): Promise<'ok' | 'gone' | 'error'> {
  try {
    await sendNotification(device.subscription, JSON.stringify({ ...payload, url: '/' }), {
      TTL: 12 * 3600,
      urgency: 'normal',
    });
    return 'ok';
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await store.del(id); // suscripción caducada o app desinstalada
      return 'gone';
    }
    console.error('push error', status, (err as Error).message);
    return 'error';
  }
}

async function runCron(store: Store) {
  const ids = await store.ids();
  const result = { devices: ids.length, sent: 0, gone: 0, errors: 0 };
  for (const id of ids) {
    const device = await store.get(id);
    if (!device) continue;
    const items = dueItems(device.schedule, tomorrowIn(device.tz));
    if (items.length === 0) continue;
    const r = await push(store, id, device, { ...buildMessage(items), tag: 'gastos-manana' });
    if (r === 'ok') result.sent++;
    else if (r === 'gone') result.gone++;
    else result.errors++;
  }
  return result;
}

// ---------------------------------------------------------------- validación

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function parseSubscription(x: unknown, allowHttp: boolean): PushSubscription | null {
  if (!isObj(x) || typeof x.endpoint !== 'string' || !isObj(x.keys)) return null;
  const { p256dh, auth } = x.keys;
  if (typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  const okProtocol = x.endpoint.startsWith('https://') || (allowHttp && x.endpoint.startsWith('http://'));
  if (!okProtocol || x.endpoint.length > 1000) return null;
  return { endpoint: x.endpoint, keys: { p256dh, auth } };
}

function parseSchedule(x: unknown): PushScheduleItem[] {
  if (!Array.isArray(x)) return [];
  return x
    .slice(0, 300)
    .filter(isObj)
    .map((s) => ({
      name: String(s.name ?? 'Gasto fijo').slice(0, 60),
      amount: Number(s.amount) || 0,
      day: Math.min(31, Math.max(1, Math.round(Number(s.day) || 1))),
      month: s.month === null || s.month === undefined ? null : Math.min(12, Math.max(1, Math.round(Number(s.month)))),
      period: [1, 3, 6, 12].includes(Number(s.period)) ? Number(s.period) : undefined,
      startMonth: /^\d{4}-\d{2}$/.test(String(s.startMonth)) ? String(s.startMonth) : '1970-01',
      endMonth: /^\d{4}-\d{2}$/.test(String(s.endMonth)) ? String(s.endMonth) : null,
      approx: s.approx === true,
      actualAmounts: parseActualAmounts(s.actualAmounts),
      skip: Array.isArray(s.skip)
        ? s.skip.map(String).filter((k) => /^\d{4}-\d{2}$/.test(k)).slice(-36)
        : undefined,
    }));
}

/** Importes reales por mes (YYYY-MM → número); como mucho 36 meses */
function parseActualAmounts(x: unknown): Record<string, number> | undefined {
  if (!isObj(x)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(x).slice(-36)) {
    if (/^\d{4}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------- handlers

export async function GET(request: Request): Promise<Response> {
  const auth = request.headers.get('authorization');
  if (auth) {
    const secret = process.env.CRON_SECRET;
    if (!secret || auth !== `Bearer ${secret}`) return json({ error: 'unauthorized' }, 401);
    const store = createStore();
    if (!store || !configureVapid()) return json({ error: 'not-configured' }, 503);
    return json(await runCron(store));
  }
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  if (!publicKey || !createStore()) return json({ error: 'not-configured' }, 503);
  return json({ publicKey });
}

export async function POST(request: Request): Promise<Response> {
  const store = createStore();
  if (!store || !configureVapid()) return json({ error: 'not-configured' }, 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  if (!isObj(body) || typeof body.deviceId !== 'string' || !/^[a-f0-9]{32}$/.test(body.deviceId)) {
    return json({ error: 'bad-request' }, 400);
  }
  const id = body.deviceId;

  switch (body.action) {
    case 'subscribe': {
      const subscription = parseSubscription(body.subscription, process.env.PUSH_MEMORY_STORE === '1');
      if (!subscription) return json({ error: 'bad-subscription' }, 400);
      const tz = typeof body.tz === 'string' && body.tz.length < 64 ? body.tz : DEFAULT_TZ;
      await store.set(id, { subscription, schedule: parseSchedule(body.schedule), tz, updatedAt: Date.now() });
      return json({ ok: true });
    }
    case 'unsubscribe':
      await store.del(id);
      return json({ ok: true });
    case 'test': {
      const device = await store.get(id);
      if (!device) return json({ error: 'not-subscribed' }, 404);
      const tomorrow = dueItems(device.schedule, tomorrowIn(device.tz));
      const payload = tomorrow.length
        ? { ...buildMessage(tomorrow), tag: 'test' }
        : { title: 'Mis Gastos', body: 'Las notificaciones funcionan ✅ Te avisaré la tarde antes de cada gasto fijo.', tag: 'test' };
      const r = await push(store, id, device, payload);
      return r === 'ok' ? json({ ok: true }) : json({ error: r }, r === 'gone' ? 410 : 502);
    }
    default:
      return json({ error: 'bad-action' }, 400);
  }
}
