// La fecha de lectura es mes + año. Se guarda como "YYYY-MM-01" (columna `date`).

export const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export const MIN_YEAR = 1950;

export interface YearMonth {
  year: number;
  /** 1 a 12 */
  month: number;
}

export function toIso({ year, month }: YearMonth): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function parseIso(iso: string): YearMonth {
  const [y, m] = iso.split("-").map(Number);
  return { year: y, month: m };
}

export function currentYearMonth(now = new Date()): YearMonth {
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** Mes y año actuales: es el valor por defecto al marcar un libro como leído. */
export function currentMonthIso(): string {
  return toIso(currentYearMonth());
}

/** "diciembre de 2026" */
export function formatMonth(iso: string): string {
  const { year, month } = parseIso(iso);
  return `${MONTHS[month - 1]} de ${year}`;
}

/** No se pueden registrar lecturas en meses futuros. */
export function isFuture(ym: YearMonth, now = new Date()): boolean {
  const cur = currentYearMonth(now);
  return ym.year > cur.year || (ym.year === cur.year && ym.month > cur.month);
}
