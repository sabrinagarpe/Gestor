/**
 * Sincronización cifrada extremo a extremo (función serverless de Vercel).
 *
 * El servidor solo guarda, por cada copia (vaultId):
 *   - el hash SHA-256 de la clave de acceso (authKey)
 *   - un número de versión
 *   - los datos CIFRADOS en el móvil (no puede descifrarlos: la clave nunca llega aquí)
 *
 * POST /api/sync { action: 'pull' | 'push' | 'delete', vaultId, authKey, baseVersion?, blob? }
 */
import { Redis } from '@upstash/redis';
import { createHash } from 'node:crypto';

const MAX_BLOB_CHARS = 3_500_000; // por debajo del límite de 4,5 MB de Vercel

interface Kv {
  get(key: string): Promise<string | null>;
  setNx(key: string, value: string): Promise<boolean>;
  del(...keys: string[]): Promise<void>;
  /** Escribe versión y datos solo si la versión actual es `expected` (operación atómica) */
  compareAndSet(vKey: string, blobKey: string, expected: string, next: string, blob: string): Promise<boolean>;
}

const CAS_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
if (cur or '0') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], ARGV[3])
return 1`;

function createKv(): Kv | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    const redis = new Redis({ url, token, automaticDeserialization: false });
    return {
      get: (k) => redis.get<string>(k),
      setNx: async (k, v) => (await redis.set(k, v, { nx: true })) !== null,
      del: async (...ks) => void (await redis.del(...ks)),
      compareAndSet: async (vKey, blobKey, expected, next, blob) =>
        Number(await redis.eval(CAS_SCRIPT, [vKey, blobKey], [expected, next, blob])) === 1,
    };
  }
  if (process.env.PUSH_MEMORY_STORE === '1') {
    const g = globalThis as unknown as { __syncMem?: Map<string, string> };
    const mem = (g.__syncMem ??= new Map());
    return {
      get: async (k) => mem.get(k) ?? null,
      setNx: async (k, v) => (mem.has(k) ? false : (mem.set(k, v), true)),
      del: async (...ks) => ks.forEach((k) => mem.delete(k)),
      compareAndSet: async (vKey, blobKey, expected, next, blob) => {
        if ((mem.get(vKey) ?? '0') !== expected) return false;
        mem.set(vKey, next);
        mem.set(blobKey, blob);
        return true;
      },
    };
  }
  return null;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

function parseBlob(x: unknown): { iv: string; ct: string } | null {
  if (!isObj(x) || typeof x.iv !== 'string' || typeof x.ct !== 'string') return null;
  if (!/^[A-Za-z0-9+/=]{16,24}$/.test(x.iv) || !/^[A-Za-z0-9+/=]+$/.test(x.ct)) return null;
  if (x.ct.length > MAX_BLOB_CHARS) return null;
  return { iv: x.iv, ct: x.ct };
}

export async function POST(request: Request): Promise<Response> {
  const kv = createKv();
  if (!kv) return json({ error: 'not-configured' }, 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  if (
    !isObj(body) ||
    typeof body.vaultId !== 'string' ||
    !/^[a-f0-9]{32}$/.test(body.vaultId) ||
    typeof body.authKey !== 'string' ||
    !/^[a-f0-9]{64}$/.test(body.authKey)
  ) {
    return json({ error: 'bad-request' }, 400);
  }

  const base = `mg:vault:${body.vaultId}`;
  const keys = { auth: `${base}:auth`, version: `${base}:v`, blob: `${base}:blob` };
  const authHash = sha256(body.authKey);
  const storedAuth = await kv.get(keys.auth);
  if (storedAuth && storedAuth !== authHash) return json({ error: 'forbidden' }, 403);

  switch (body.action) {
    case 'pull': {
      if (!storedAuth) return json({ error: 'not-found' }, 404);
      const [version, blob] = await Promise.all([kv.get(keys.version), kv.get(keys.blob)]);
      return json({ version: Number(version ?? 0), blob: blob ? JSON.parse(blob) : null });
    }

    case 'push': {
      const blob = parseBlob(body.blob);
      const baseVersion = Number(body.baseVersion);
      if (!blob || !Number.isInteger(baseVersion) || baseVersion < 0) return json({ error: 'bad-request' }, 400);
      if (!storedAuth) {
        if (baseVersion !== 0) return json({ error: 'not-found' }, 404);
        // Crear la copia; si otro dispositivo la creó a la vez, se comprueba que sea la misma clave
        if (!(await kv.setNx(keys.auth, authHash)) && (await kv.get(keys.auth)) !== authHash) {
          return json({ error: 'forbidden' }, 403);
        }
      }
      const next = baseVersion + 1;
      const ok = await kv.compareAndSet(keys.version, keys.blob, String(baseVersion), String(next), JSON.stringify(blob));
      if (!ok) return json({ error: 'conflict' }, 409);
      return json({ version: next });
    }

    case 'delete':
      if (storedAuth) await kv.del(keys.auth, keys.version, keys.blob);
      return json({ ok: true });

    default:
      return json({ error: 'bad-action' }, 400);
  }
}
