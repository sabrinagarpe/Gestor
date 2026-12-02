/**
 * Formato español con separador de miles siempre (1.250,50 €).
 * Intl 'es-ES' no agrupa números de 4 cifras, por eso se formatea a mano.
 */
export function formatEUR(value: number, withSign = false): string {
  const sign = value < 0 ? '-' : withSign && value > 0 ? '+' : '';
  const [intPart, decPart] = Math.abs(value).toFixed(2).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${grouped},${decPart} €`;
}

/** Acepta "12,50", "12.50", "1.250,50" o "1250.5". Devuelve null si no es válido o es <= 0. */
export function parseAmount(input: string): number | null {
  let t = input.trim().replace(/[\s€]/g, '');
  if (!t) return null;
  if (t.includes(',')) {
    t = t.replace(/\./g, '').replace(',', '.');
  }
  if (!/^\d*\.?\d*$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

export function amountToInput(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

/** Limpia lo que el usuario teclea en un campo de importe */
export function sanitizeAmountInput(raw: string): string {
  let v = raw.replace(/[^\d.,]/g, '').replace('.', ',');
  const firstComma = v.indexOf(',');
  if (firstComma !== -1) {
    v = v.slice(0, firstComma + 1) + v.slice(firstComma + 1).replace(/[.,]/g, '').slice(0, 2);
  }
  return v;
}

export function percent(value: number): string {
  return `${value.toFixed(value < 10 && value > 0 ? 1 : 0).replace('.', ',')} %`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
