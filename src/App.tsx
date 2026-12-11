import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Book, BookStatus } from "./types";
import { sampleBooks } from "./data/sample";
import { Shelf } from "./components/Shelf";
import { AddBookModal } from "./components/AddBookModal";
import { ImportEpubModal } from "./components/ImportEpubModal";
import { BookDetail } from "./components/BookDetail";
import { UserMenu } from "./components/UserMenu";
import { useSession } from "./lib/useSession";
import {
  deleteBook,
  fetchBooks,
  insertBooks,
  updateBookStatus,
  updateReadDate,
} from "./lib/books";

type Filter = "todos" | BookStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "leído", label: "Leídos" },
  { value: "leyendo", label: "Leyendo" },
  { value: "quiero leer", label: "Quiero leer" },
];

export default function App() {
  const { session } = useSession();
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Filtros combinables: lista vacía = "Todos".
  const [filters, setSelectedFilters] = useState<BookStatus[]>([]);
  // Cada pestaña lleva su propia barra (escala 0↔1) y entre pestañas hay tramos "gap". Al elegir
  // las tres categorías, esas mismas piezas se encadenan para que parezca una sola barra:
  // 1) llena los huecos entre categorías, 2) se extiende a la izquierda hasta subrayar Todos,
  // 3) se va de las demás categorías (de derecha a izquierda) y queda solo bajo Todos.
  type Piece = { on: boolean; delay: number; dur: number; origin: "left" | "right" };
  type Gap = Piece & { left: number; width: number };
  const [sweep, setSweep] = useState<{ bars: Record<string, Piece>; gaps: Gap[] } | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const pickFilter = (f: Filter) => {
    if (sweep) return;
    if (f === "todos") return setSelectedFilters([]);
    const next = filters.includes(f) ? filters.filter((x) => x !== f) : [...filters, f];
    if (next.length < 3) return setSelectedFilters(next);
    setSelectedFilters(next);

    const order = FILTERS.map((x) => x.value as string);
    const el = order.map((v) => tabRefs.current[v]);
    if (el.some((e) => !e)) return setSelectedFilters([]);
    const L = el.map((e) => e!.offsetLeft);
    const W = el.map((e) => e!.offsetWidth);
    const R = L.map((l, k) => l + W[k]);
    const gaps = [0, 1, 2].map((k) => ({ left: R[k], width: L[k + 1] - R[k] })); // 0: Todos–Leídos, 1: Leídos–Leyendo, 2: Leyendo–Quiero
    const V = 0.45; // píxeles por milisegundo
    const t = (px: number) => px / V;
    const mk = (on: boolean, delay: number, px: number, origin: "left" | "right" = "left"): Piece => ({ on, delay, dur: t(px), origin });
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    const cats = order.slice(1);
    const base = (): { bars: Record<string, Piece>; gaps: Gap[] } => ({
      bars: Object.fromEntries(order.map((v, k) => [v, mk(k > 0, 0, W[k])])),
      gaps: gaps.map((g) => ({ ...g, ...mk(false, 0, g.width) })),
    });

    // Fase 1: llena los huecos entre categorías, de izquierda a derecha.
    const p1 = base();
    const G = 300; // ms por hueco, suave
    p1.gaps[2] = { ...gaps[2], on: true, delay: 0, dur: G, origin: "right" };
    p1.gaps[1] = { ...gaps[1], on: true, delay: G, dur: G, origin: "right" };
    const d1 = 2 * G;
    // Los huecos se montan apagados y se encienden en el siguiente cuadro, para que la transición se vea.
    setSweep(base());
    at(40, () => setSweep(p1));

    // Fase 2: se extiende hacia la izquierda, cruza el hueco y subraya Todos.
    const p2 = JSON.parse(JSON.stringify(p1)) as typeof p1;
    p2.gaps[0] = { ...gaps[0], on: true, delay: 0, dur: G, origin: "right" };
    p2.bars[order[0]] = mk(true, G, W[0], "right");
    const d2 = G + t(W[0]);
    at(40 + d1, () => setSweep(p2));

    // Fase 3: se va de las demás categorías, de derecha a izquierda, y queda solo Todos.
    const p3 = JSON.parse(JSON.stringify(p2)) as typeof p2;
    let acc = 0;
    const leave = (pc: Piece, px: number) => {
      pc.on = false;
      pc.origin = "left";
      pc.delay = t(acc);
      pc.dur = t(px);
      acc += px;
    };
    leave(p3.bars[cats[2]], W[3]);
    leave(p3.gaps[2], gaps[2].width);
    leave(p3.bars[cats[1]], W[2]);
    leave(p3.gaps[1], gaps[1].width);
    leave(p3.bars[cats[0]], W[1]);
    leave(p3.gaps[0], gaps[0].width);
    const t3 = 40 + d1 + G; // arranca apenas empieza a subrayarse Todos, sin esperar a que termine
    at(t3, () => setSweep(p3));
    at(Math.max(t3 + t(acc), 40 + d1 + d2) + 60, () => {
      setSweep(null);
      setSelectedFilters([]);
    });
  };
  const [selected, setSelected] = useState<Book | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBooks(await fetchBooks());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los libros.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo salió mal.");
    }
  };

  const loadSamples = () =>
    run(async () => {
      const created = await insertBooks(sampleBooks.map(({ id: _id, ...rest }) => rest));
      setBooks((prev) => [...prev, ...created]);
    });

  const patchBook = (book: Book, changes: Partial<Book>) => {
    const updated = { ...book, ...changes };
    setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
    setSelected(updated);
  };

  // Marcar como leído exige mes y año de lectura.
  const markRead = (book: Book, readAt: string) =>
    run(async () => {
      await updateBookStatus(book.id, "leído", readAt);
      patchBook(book, { status: "leído", readAt });
    });

  // Quiero leer / Leyendo: no llevan fecha de lectura.
  const setStatus = (book: Book, status: "quiero leer" | "leyendo") =>
    run(async () => {
      await updateBookStatus(book.id, status);
      patchBook(book, { status, readAt: undefined });
    });

  const changeReadDate = (book: Book, readAt: string) =>
    run(async () => {
      await updateReadDate(book.id, readAt);
      patchBook(book, { readAt });
    });

  const remove = (book: Book) =>
    run(async () => {
      await deleteBook(book.id);
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
      setSelected(null);
    });

  // Más recientes primero: por fecha de lectura y, si no tiene (quiero leer / leyendo), por fecha de carga.
  const visible = useMemo(() => {
    const when = (b: Book) => Date.parse(b.readAt ?? b.addedAt ?? "") || 0;
    const added = (b: Book) => Date.parse(b.addedAt ?? "") || 0;
    return books
      .filter((b) => filters.length === 0 || filters.includes(b.status))
      // Los que estoy leyendo van primero; después, el más reciente primero.
      .sort(
        (x, y) =>
          Number(y.status === "leyendo") - Number(x.status === "leyendo") ||
          when(y) - when(x) ||
          added(y) - added(x),
      );
  }, [books, filters]);

  const count = (f: Filter) =>
    f === "todos" ? books.length : books.filter((b) => b.status === f).length;

  return (
    <div className="app">
      <header className="topbar">
        <h1>Mi Biblioteca</h1>
        <nav className="tabs" aria-label="Filtrar libros">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              ref={(el) => {
                tabRefs.current[f.value] = el;
              }}
              className={
                (f.value === "todos" ? filters.length === 0 : filters.includes(f.value as BookStatus))
                  ? "tab active"
                  : "tab"
              }
              aria-pressed={f.value === "todos" ? filters.length === 0 : filters.includes(f.value as BookStatus)}
              onClick={() => pickFilter(f.value)}
            >
              {f.label} <span className="count">{count(f.value)}</span>
              {(() => {
                const active = f.value === "todos" ? filters.length === 0 : filters.includes(f.value as BookStatus);
                const bar = sweep?.bars[f.value];
                return (
                  <span
                    className="tab-bar"
                    aria-hidden="true"
                    style={{
                      transform: `scaleX(${(bar ? bar.on : active) ? 1 : 0})`,
                      transformOrigin: bar?.origin === "right" ? "right center" : "left center",
                      ...(bar ? { transitionDuration: `${bar.dur}ms`, transitionDelay: `${bar.delay}ms`, transitionTimingFunction: "linear" } : {}),
                    }}
                  />
                );
              })()}
            </button>
          ))}
          {sweep?.gaps.map((g, k) => (
            <span
              key={k}
              className="tab-bar gap-bar"
              aria-hidden="true"
              style={{
                left: g.left,
                width: g.width,
                transform: `scaleX(${g.on ? 1 : 0})`,
                transformOrigin: g.origin === "right" ? "right center" : "left center",
                transitionDuration: `${g.dur}ms`,
                transitionDelay: `${g.delay}ms`,
                transitionTimingFunction: "ease-in-out",
              }}
            />
          ))}
        </nav>
        <div className="actions">
          <button className="add" onClick={() => setAdding(true)}>
            + Agregar libro
          </button>
          <button className="link import-btn" onClick={() => setImporting(true)}>
            Importar EPUBs
          </button>
        </div>
        {session && (
          <UserMenu
            userId={session.user.id}
            email={session.user.email}
            signOutLabel="Cerrar sesión"
            onSignedOut={() => {
              window.location.hash = "";
            }}
          />
        )}
      </header>

      <main>
        {error && (
          <p className="app-error" role="alert">
            {error}{" "}
            <button className="link" onClick={load}>
              Reintentar
            </button>
          </p>
        )}

        {!loading && !error && books.length === 0 && (
          <div className="empty">
            <p>Tu biblioteca está vacía.</p>
            <button className="add" onClick={loadSamples}>
              Cargar libros de ejemplo
            </button>
          </div>
        )}

        <Shelf books={visible} onSelect={setSelected} />
      </main>

      {importing && (
        <ImportEpubModal
          existing={books}
          onImported={(created) => setBooks((prev) => [...prev, ...created])}
          onClose={() => setImporting(false)}
        />
      )}

      {adding && (
        <AddBookModal
          existingIsbns={books.flatMap((b) => (b.isbn ? [b.isbn] : []))}
          onAdded={(book) => setBooks((prev) => [...prev, book])}
          onClose={() => setAdding(false)}
        />
      )}

      {selected && (
        <BookDetail
          key={selected.id}
          book={selected}
          onMarkRead={markRead}
          onSetStatus={setStatus}
          onChangeReadDate={changeReadDate}
          onDelete={remove}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
