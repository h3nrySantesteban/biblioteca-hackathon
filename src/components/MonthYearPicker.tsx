import { MIN_YEAR, MONTHS, currentYearMonth, isFuture, parseIso, toIso } from "../lib/readDate";

interface Props {
  /** "YYYY-MM-01" */
  value: string;
  onChange: (iso: string) => void;
  label?: string;
  /** Sin marco ni título: para editar la fecha en el lugar donde se muestra. */
  compact?: boolean;
}

/** Selector de mes y año (dos listas: funciona igual en todos los navegadores). */
export function MonthYearPicker({ value, onChange, label = "¿Cuándo lo leíste?", compact }: Props) {
  const { year, month } = parseIso(value);
  const cur = currentYearMonth();
  const years = Array.from({ length: cur.year - MIN_YEAR + 1 }, (_, i) => cur.year - i);

  // Al cambiar de año, el mes se ajusta si quedaría en el futuro.
  const change = (next: { year: number; month: number }) =>
    onChange(toIso(isFuture(next) ? { year: next.year, month: cur.month } : next));

  return (
    <fieldset className={`month-picker${compact ? " compact" : ""}`}>
      {compact ? <legend className="sr-only">{label}</legend> : <legend>{label}</legend>}
      <div className="month-picker-row">
        <select
          aria-label="Mes"
          value={month}
          onChange={(e) => change({ year, month: Number(e.target.value) })}
        >
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1} disabled={isFuture({ year, month: i + 1 })}>
              {name[0].toUpperCase() + name.slice(1)}
            </option>
          ))}
        </select>
        <select
          aria-label="Año"
          value={year}
          onChange={(e) => change({ year: Number(e.target.value), month })}
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}
