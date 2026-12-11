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
  const [sweep, setSweep] = useState<{ left: number; width: number; animate: boolean } | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const pickFilter = (f: Filter) => {
    if (sweep) return;
    if (f === "todos") return setSelectedFilters([]);
    const next = filters.includes(f) ? filters.filter((x) => x !== f) : [...filters, f];
    if (next.length < 3) return setSelectedFilters(next);

    // Se eligieron las tres: la barra recorre todas las categorías de izquierda a derecha
    // y luego se borra de derecha a izquierda hasta quedar solo bajo "Todos".
    setSelectedFilters(next);
    const first = tabRefs.current["todos"];
    const last = tabRefs.current["quiero leer"];
    if (!first || !last) return setSelectedFilters([]);
    const full = last.offsetLeft + last.offsetWidth - first.offsetLeft;
    setSweep({ left: first.offsetLeft, width: 0, animate: false });
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    at(30, () => setSweep({ left: first.offsetLeft, width: full, animate: true }));
    at(780, () => setSweep({ left: first.offsetLeft, width: first.offsetWidth, animate: true }));
    at(1350, () => {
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
        <nav className={`tabs${sweep ? " sweeping" : ""}`} aria-label="Filtrar libros">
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
            </button>
          ))}
          {sweep && (
            <span
              className="tab-sweep"
              aria-hidden="true"
              style={{ left: sweep.left, width: sweep.width, transition: sweep.animate ? undefined : "none" }}
            />
          )}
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
