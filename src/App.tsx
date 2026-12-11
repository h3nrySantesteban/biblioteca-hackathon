import { useCallback, useEffect, useMemo, useState } from "react";
import type { Book, BookStatus } from "./types";
import { sampleBooks } from "./data/sample";
import { Shelf } from "./components/Shelf";
import { AddBookModal } from "./components/AddBookModal";
import { UserMenu } from "./components/UserMenu";
import { useSession } from "./lib/useSession";
import { deleteBook, fetchBooks, insertBooks, updateBookStatus } from "./lib/books";

type Filter = "todos" | BookStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "leído", label: "Leídos" },
  { value: "quiero leer", label: "Quiero leer" },
];

export default function App() {
  const { session } = useSession();
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("todos");
  const [selected, setSelected] = useState<Book | null>(null);
  const [adding, setAdding] = useState(false);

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

  const toggleStatus = (book: Book) =>
    run(async () => {
      const next: BookStatus = book.status === "leído" ? "quiero leer" : "leído";
      await updateBookStatus(book.id, next);
      setBooks((prev) => prev.map((b) => (b.id === book.id ? { ...b, status: next } : b)));
      setSelected({ ...book, status: next });
    });

  const remove = (book: Book) =>
    run(async () => {
      await deleteBook(book.id);
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
      setSelected(null);
    });

  const visible = useMemo(
    () => (filter === "todos" ? books : books.filter((b) => b.status === filter)),
    [books, filter],
  );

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
              className={filter === f.value ? "tab active" : "tab"}
              onClick={() => setFilter(f.value)}
            >
              {f.label} <span className="count">{count(f.value)}</span>
            </button>
          ))}
        </nav>
        <button className="add" onClick={() => setAdding(true)}>
          + Agregar libro
        </button>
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

      {adding && (
        <AddBookModal
          existingIsbns={books.flatMap((b) => (b.isbn ? [b.isbn] : []))}
          onAdded={(book) => setBooks((prev) => [...prev, book])}
          onClose={() => setAdding(false)}
        />
      )}

      {selected && (
        <div className="overlay" onClick={() => setSelected(null)}>
          <div className="detail" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2>{selected.title}</h2>
            <p className="authors">{selected.authors.join(", ")}</p>
            <p>
              <span className={`badge ${selected.status === "leído" ? "read" : "want"}`}>
                {selected.status}
              </span>{" "}
              <span className="badge">{selected.format}</span>
            </p>
            {selected.isbn && <p className="meta">ISBN {selected.isbn}</p>}
            <div className="detail-actions">
              <button className="close" onClick={() => toggleStatus(selected)}>
                {selected.status === "leído" ? "Pasar a quiero leer" : "Marcar como leído"}
              </button>
              <button className="link" onClick={() => remove(selected)}>
                Eliminar
              </button>
              <button className="link muted" onClick={() => setSelected(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
