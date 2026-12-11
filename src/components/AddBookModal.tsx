import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Book, BookFormat, BookStatus } from "../types";
import { insertBooks } from "../lib/books";
import {
  lookupIsbn,
  normalizeIsbn,
  searchBooks,
  type BookDraft,
  type SearchResult,
} from "../lib/lookup";
import { Scanner } from "./Scanner";
import { MonthYearPicker } from "./MonthYearPicker";
import { currentMonthIso } from "../lib/readDate";

interface Props {
  existingIsbns: string[];
  onAdded: (book: Book) => void;
  onClose: () => void;
}

type Step = "scan" | "search" | "looking" | "form";

const MIN_QUERY = 3;
const DEBOUNCE_MS = 450;

const EMPTY: BookDraft = {
  title: "",
  authors: [],
  status: "quiero leer",
  format: "físico",
  source: "manual",
};

export function AddBookModal({ existingIsbns, onAdded, onClose }: Props) {
  const [step, setStep] = useState<Step>("scan");
  const [cameraOn, setCameraOn] = useState(true);
  const [isbnText, setIsbnText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Campos del formulario de confirmación.
  const [draft, setDraft] = useState<BookDraft>(EMPTY);
  const [authorsText, setAuthorsText] = useState("");
  const [pagesText, setPagesText] = useState("");
  // Mes y año de lectura: obligatorio si el libro se carga como "leído". Por defecto, el actual.
  const [readAt, setReadAt] = useState(currentMonthIso());

  // Búsqueda por título/autor.
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const handled = useRef(false);

  // Búsqueda con espera (debounce) y cancelación de la consulta anterior.
  useEffect(() => {
    if (step !== "search") return;
    const q = query.trim();
    if (q.length < MIN_QUERY) {
      setResults([]);
      setSearched(false);
      setSearching(false);
      setSearchError(null);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    setSearchError(null);
    const timer = setTimeout(async () => {
      try {
        const found = await searchBooks(q, controller.signal);
        setResults(found);
        setSearched(true);
      } catch (e) {
        if (!controller.signal.aborted) {
          setResults([]);
          setSearchError("No se pudo buscar ahora. Probá de nuevo en un momento.");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, step]);

  const openForm = (d: BookDraft, message: string | null) => {
    setDraft(d);
    setAuthorsText(d.authors.join(", "));
    setPagesText(d.pages ? String(d.pages) : "");
    setReadAt(currentMonthIso());
    setNotice(message);
    setError(null);
    setStep("form");
  };

  const search = useCallback(
    async (isbn: string) => {
      setStep("looking");
      setError(null);
      const found = await lookupIsbn(isbn);
      const dup = existingIsbns.includes(isbn) ? " Ya tenés este libro en tu biblioteca." : "";
      if (found) {
        openForm(found, `Encontrado por ISBN. Revisá los datos antes de guardar.${dup}`);
      } else {
        openForm(
          { ...EMPTY, isbn, source: "manual" },
          `No encontré datos para el ISBN ${isbn}. Completalos a mano.${dup}`,
        );
      }
    },
    [existingIsbns],
  );

  const onDetected = useCallback(
    (text: string) => {
      if (handled.current) return;
      const isbn = normalizeIsbn(text);
      if (!isbn) return; // no es un ISBN válido: sigue escaneando
      handled.current = true;
      setCameraOn(false);
      search(isbn);
    },
    [search],
  );

  const submitIsbn = (e: FormEvent) => {
    e.preventDefault();
    const isbn = normalizeIsbn(isbnText);
    if (!isbn) {
      setError("Ese ISBN no es válido. Revisá los dígitos (10 o 13).");
      return;
    }
    handled.current = true;
    setCameraOn(false);
    search(isbn);
  };

  const backToScan = () => {
    handled.current = false;
    setIsbnText("");
    setError(null);
    setNotice(null);
    setCameraOn(true);
    setStep("scan");
  };

  const goSearch = () => {
    setCameraOn(false); // al salir de "scan" se desmonta el escáner y se apaga la cámara
    setError(null);
    setNotice(null);
    setStep("search");
  };

  const pickResult = (r: SearchResult) => {
    const dup =
      r.draft.isbn && existingIsbns.includes(r.draft.isbn)
        ? " Ya tenés este libro en tu biblioteca."
        : "";
    openForm(r.draft, `Revisá los datos antes de guardar.${dup}`);
  };

  const backFromForm = () => (draft.source === "búsqueda" ? goSearch() : backToScan());

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const pages = Number(pagesText);
      const [created] = await insertBooks([
        {
          ...draft,
          title: draft.title.trim(),
          authors: authorsText.split(",").map((a) => a.trim()).filter(Boolean),
          pages: Number.isFinite(pages) && pages > 0 ? Math.round(pages) : undefined,
          isbn: draft.isbn?.trim() || undefined,
          readAt: draft.status === "leído" ? readAt : undefined,
        },
      ]);
      onAdded(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el libro.");
      setSaving(false);
    }
  }

  const set = <K extends keyof BookDraft>(key: K, value: BookDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  return (
    <div className="overlay" onClick={onClose}>
      <div className="detail add-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Agregar libro">
        <h2>Agregar libro</h2>

        {(step === "scan" || step === "search") && (
          <div className="mode-tabs" role="tablist" aria-label="Cómo agregar el libro">
            <button
              role="tab"
              aria-selected={step === "scan"}
              className={step === "scan" ? "mode-tab active" : "mode-tab"}
              onClick={backToScan}
            >
              Escanear
            </button>
            <button
              role="tab"
              aria-selected={step === "search"}
              className={step === "search" ? "mode-tab active" : "mode-tab"}
              onClick={goSearch}
            >
              Buscar por título
            </button>
          </div>
        )}

        {step === "search" && (
          <>
            <label>
              Título o autor
              <input
                type="search"
                placeholder="Ej: Rayuela Cortázar"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
            </label>

            {searching && <p className="authors">Buscando…</p>}
            {searchError && <p className="auth-msg error">{searchError}</p>}
            {!searching && !searchError && searched && results.length === 0 && (
              <p className="authors">No encontré resultados. Probá con otras palabras o cargalo a mano.</p>
            )}
            {!searching && !searchError && query.trim().length > 0 && query.trim().length < MIN_QUERY && (
              <p className="authors">Escribí al menos {MIN_QUERY} letras.</p>
            )}

            {results.length > 0 && (
              <ul className="results" aria-label="Resultados">
                {results.map((r) => (
                  <li key={r.key}>
                    <button type="button" className="result" onClick={() => pickResult(r)}>
                      {r.draft.cover ? (
                        <img
                          src={r.draft.cover}
                          alt=""
                          loading="lazy"
                          onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                        />
                      ) : (
                        <span className="result-nocover" aria-hidden="true" />
                      )}
                      <span className="result-text">
                        <strong>{r.draft.title}</strong>
                        <span>
                          {r.draft.authors.slice(0, 2).join(", ") || "Autor desconocido"}
                          {r.year ? ` · ${r.year}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="detail-actions">
              <button className="link" type="button" onClick={() => openForm(EMPTY, null)}>
                Cargar a mano
              </button>
              <button className="link muted" type="button" onClick={onClose}>
                Cancelar
              </button>
            </div>
          </>
        )}

        {step === "scan" && (
          <>
            <p className="authors">Apuntá la cámara al código de barras de la contraportada.</p>
            {cameraOn ? (
              <Scanner
                onDetected={onDetected}
                onError={(m) => {
                  setCameraOn(false);
                  setError(m);
                }}
              />
            ) : (
              error && <div className="scanner scanner-off">Cámara no disponible</div>
            )}

            <form className="isbn-form" onSubmit={submitIsbn}>
              <label>
                ¿Sin cámara? Escribí el ISBN
                <input
                  inputMode="numeric"
                  placeholder="978…"
                  value={isbnText}
                  onChange={(e) => setIsbnText(e.target.value)}
                />
              </label>
              <button className="close" type="submit">
                Buscar
              </button>
            </form>

            {error && <p className="auth-msg error">{error}</p>}

            <div className="detail-actions">
              <button className="link" type="button" onClick={() => openForm(EMPTY, null)}>
                Cargar a mano
              </button>
              <button className="link muted" type="button" onClick={onClose}>
                Cancelar
              </button>
            </div>
          </>
        )}

        {step === "looking" && <p className="authors">Buscando el libro…</p>}

        {step === "form" && (
          <form className="add-form" onSubmit={save}>
            {notice && <p className="auth-msg">{notice}</p>}

            <div className="add-preview">
              {draft.cover ? (
                <img src={draft.cover} alt="" onError={(e) => (e.currentTarget.style.display = "none")} />
              ) : null}
              <div className="add-fields">
                <label>
                  Título
                  <input required value={draft.title} onChange={(e) => set("title", e.target.value)} autoFocus />
                </label>
                <label>
                  Autores (separados por coma)
                  <input value={authorsText} onChange={(e) => setAuthorsText(e.target.value)} />
                </label>
              </div>
            </div>

            <div className="add-row">
              <label>
                Estado
                <select value={draft.status} onChange={(e) => set("status", e.target.value as BookStatus)}>
                  <option value="quiero leer">Quiero leer</option>
                  <option value="leyendo">Leyendo</option>
                  <option value="leído">Leído</option>
                </select>
              </label>
              <label>
                Formato
                <select value={draft.format} onChange={(e) => set("format", e.target.value as BookFormat)}>
                  <option value="físico">Físico</option>
                  <option value="ebook">Ebook</option>
                  <option value="audiolibro">Audiolibro</option>
                </select>
              </label>
            </div>
            {draft.status === "leído" && (
              <MonthYearPicker value={readAt} onChange={setReadAt} label="¿Cuándo lo leíste? (obligatorio)" />
            )}

            <div className="add-row">
              <label>
                ISBN
                <input value={draft.isbn ?? ""} onChange={(e) => set("isbn", e.target.value)} />
              </label>
              <label>
                Páginas
                <input inputMode="numeric" value={pagesText} onChange={(e) => setPagesText(e.target.value)} />
              </label>
            </div>
            <label>
              Editorial
              <input value={draft.publisher ?? ""} onChange={(e) => set("publisher", e.target.value)} />
            </label>

            {error && <p className="auth-msg error">{error}</p>}

            <div className="detail-actions">
              <button className="close" type="submit" disabled={saving || !draft.title.trim()}>
                {saving ? "Guardando…" : "Guardar en mi biblioteca"}
              </button>
              <button className="link" type="button" onClick={backFromForm} disabled={saving}>
                {draft.source === "búsqueda" ? "Volver a los resultados" : "Escanear otro"}
              </button>
              <button className="link muted" type="button" onClick={onClose} disabled={saving}>
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
