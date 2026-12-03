import type { AppData } from '../types';
import { anchorMonth, cycleMonths, FREQUENCY_LABEL } from './budget';
import { todayISO } from './date';

/** "2026-12" → "12/2026" */
const monthLabel = (key: string) => `${key.slice(5, 7)}/${key.slice(0, 4)}`;
import { parseAppData } from './storage';

/**
 * En iOS (sobre todo en modo standalone) la descarga directa puede no funcionar;
 * si el navegador permite compartir archivos se abre la hoja de compartir
 * ("Guardar en Archivos", AirDrop, Mail...). Si no, descarga clásica.
 */
async function saveFile(filename: string, content: string, mime: string): Promise<void> {
  const blob = new Blob([content], { type: mime });
  const file = new File([blob], filename, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const isTouchDevice = 'ontouchend' in document;

  if (isTouchDevice && nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: filename });
      return;
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function exportJSON(data: AppData): Promise<void> {
  const payload = { app: 'mis-gastos', exportedAt: new Date().toISOString(), ...data };
  await saveFile(`mis-gastos-backup-${todayISO()}.json`, JSON.stringify(payload, null, 2), 'application/json');
}

function csvCell(value: string): string {
  return /[";\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV con ';' y coma decimal + BOM UTF-8 para que Excel en español lo abra bien. */
export async function exportCSV(data: AppData): Promise<void> {
  const catName = (id: string | null) => data.categories.find((c) => c.id === id)?.name ?? '';
  const rows = [['Fecha', 'Tipo', 'Categoría', 'Concepto', 'Importe (€)']];
  [...data.transactions]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .forEach((t) => {
      const [y, m, d] = t.date.split('-');
      rows.push([
        `${d}/${m}/${y}`,
        t.type === 'income' ? 'Ingreso' : 'Gasto',
        t.type === 'income' ? '' : catName(t.categoryId),
        t.note,
        (t.type === 'income' ? t.amount : -t.amount).toFixed(2).replace('.', ','),
      ]);
    });

  if (data.recurring.length) {
    rows.push([], ['Gastos e ingresos fijos'], ['Nombre', 'Tipo', 'Frecuencia', 'Categoría', 'Día de cobro', 'Desde', 'Hasta', 'Importe (€)']);
    data.recurring.forEach((r) => {
      rows.push([
        r.name,
        r.kind === 'income' ? 'Ingreso' : 'Gasto',
        FREQUENCY_LABEL[r.frequency],
        r.kind === 'income' ? '' : catName(r.categoryId),
        r.frequency === 'monthly'
          ? `Día ${r.day}`
          : cycleMonths(r.frequency, anchorMonth(r)).map((m) => `${r.day}/${m}`).join(', '),
        monthLabel(r.startMonth),
        r.endMonth ? monthLabel(r.endMonth) : 'Sin fin',
        (r.kind === 'income' ? r.amount : -r.amount).toFixed(2).replace('.', ','),
      ]);
    });
  }

  const csv = '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
  await saveFile(`mis-gastos-movimientos-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
}

export async function readBackupFile(file: File): Promise<AppData> {
  const text = await file.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  const data = parseAppData(json);
  if (!data) throw new Error('El archivo no tiene el formato de copia de seguridad de Mis Gastos.');
  return data;
}
