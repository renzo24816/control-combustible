import * as XLSX from 'xlsx';
import type { FuelLimitRecord, FuelMovementRecord } from '../types/fuel';

/**
 * Obtiene la fecha actual en formatos DD/MM/YYYY y YYYY-MM-DD.
 */
export function getTodayDates(): { formatted: string; iso: string } {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear());
  return {
    formatted: `${day}/${month}/${year}`,
    iso: `${year}-${month}-${day}`,
  };
}

/**
 * Convierte YYYY-MM-DD -> DD/MM/YYYY.
 */
export function isoToFormattedDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Valida y convierte DD/MM/YYYY -> YYYY-MM-DD.
 * Retorna null si la fecha no es válida.
 */
export function parseFormattedDateToIso(formatted: string): string | null {
  const clean = formatted.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(clean);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
    return null;
  }

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }

  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Formatea números con separadores de miles y hasta 2 decimales.
 */
export function formatGallons(value: number): string {
  return new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function fuelTypeLabel(fuelType: string): string {
  return fuelType === 'gasolina' ? 'Gasolina' : 'Petróleo';
}

export function movementTypeLabel(movementType: string): string {
  return movementType === 'entrada' ? 'Entrada' : 'Salida';
}

/**
 * Determina el rango de inicio (YYYY-MM-DD) según el período del límite.
 */
export function getPeriodStartIso(period: string, referenceIso?: string): string {
  const ref = referenceIso ? new Date(`${referenceIso}T12:00:00`) : new Date();
  const y = ref.getFullYear();
  const m = ref.getMonth();
  const d = ref.getDate();

  if (period === 'diario') {
    return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  if (period === 'semanal') {
    const dayOfWeek = ref.getDay(); // 0 = domingo, 1 = lunes
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(y, m, d + diffToMonday);
    return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(
      monday.getDate()
    ).padStart(2, '0')}`;
  }

  // mensual
  return `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

/**
 * Calcula el consumo acumulado en salidas para un límite específico dentro de su período actual.
 */
export function computeLimitConsumption(
  limit: FuelLimitRecord,
  movements: FuelMovementRecord[],
  referenceIso?: string
): { consumed: number; percentage: number; status: 'normal' | 'alerta' | 'excedido' } {
  const periodStart = getPeriodStartIso(limit.period, referenceIso);
  const targetNormalized = limit.targetName.trim().toLowerCase();

  const consumed = movements.reduce((acc, mov) => {
    if (mov.movementType !== 'salida') return acc;
    if (mov.dateIso < periodStart) return acc;
    if (limit.fuelType !== 'todos' && mov.fuelType !== limit.fuelType) return acc;

    const matchName =
      limit.targetType === 'vehiculo'
        ? mov.vehicleName.trim().toLowerCase() === targetNormalized
        : mov.operatorName.trim().toLowerCase() === targetNormalized;

    return matchName ? acc + Number(mov.gallons || 0) : acc;
  }, 0);

  const percentage = limit.maxGallons > 0 ? (consumed / limit.maxGallons) * 100 : 0;
  const status = percentage >= 100 ? 'excedido' : percentage >= 80 ? 'alerta' : 'normal';

  return { consumed, percentage, status };
}

/**
 * Mapea los registros de combustible a filas legibles para Excel.
 */
function buildFuelExportRows(movements: FuelMovementRecord[]) {
  return movements.map((m) => ({
    'Tipo de Combustible': fuelTypeLabel(m.fuelType),
    Fecha: m.dateFormatted,
    'Nombre del Conductor': m.operatorName || '-',
    Vehículo: m.vehicleName || '-',
    'Labor a Realizar': m.workTask || '-',
    Fundo: m.farmName || '-',
    Ingreso: m.entryNote || '-',
    'Cantidad por Confirmar (gal)':
      typeof m.pendingQuantity === 'number' && m.pendingQuantity > 0 ? m.pendingQuantity : 0,
    'Cantidad de Combustible (gal)': Number(m.gallons || 0),
    'Registrado por': m.createdBy || '-',
  }));
}

/**
 * Exporta los movimientos de combustible a un archivo Excel (.xlsx) real.
 */
export function exportFuelToExcel(
  movements: FuelMovementRecord[],
  fileNamePrefix = 'combustible',
  rangeLabel?: string
): void {
  const rows = buildFuelExportRows(movements);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 20 }, // Tipo de Combustible
    { wch: 12 }, // Fecha
    { wch: 24 }, // Nombre del Conductor
    { wch: 20 }, // Vehículo
    { wch: 28 }, // Labor a Realizar
    { wch: 18 }, // Fundo
    { wch: 18 }, // Ingreso
    { wch: 24 }, // Cantidad por Confirmar
    { wch: 24 }, // Cantidad de Combustible
    { wch: 18 }, // Registrado por
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Combustible');

  const suffix = rangeLabel || getTodayDates().formatted.replace(/\//g, '-');
  XLSX.writeFile(workbook, `${fileNamePrefix}_${suffix}.xlsx`);
}

/**
 * Copia los datos de combustible en formato tabular (TSV) para pegar directamente en Excel.
 */
export async function copyFuelForExcel(movements: FuelMovementRecord[]): Promise<void> {
  const rows = buildFuelExportRows(movements);
  if (rows.length === 0) {
    throw new Error('No hay registros para copiar.');
  }

  const headers = Object.keys(rows[0]);
  const sanitizeCell = (val: unknown) =>
    String(val ?? '')
      .replace(/[\t\r\n]+/g, ' ')
      .trim();

  const lines = [
    headers.join('\t'),
    ...rows.map((row) =>
      headers.map((header) => sanitizeCell(row[header as keyof typeof row])).join('\t')
    ),
  ];

  const tsvText = lines.join('\n');

  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(tsvText);
    return;
  }

  // Fallback para contextos sin clipboard API async
  const textarea = document.createElement('textarea');
  textarea.value = tsvText;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!copied) {
    throw new Error('No se pudo copiar al portapapeles.');
  }
}
