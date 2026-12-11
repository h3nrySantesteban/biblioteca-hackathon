import { useEffect, useRef, useState } from "react";
import type { Book, BookSource } from "../types";
import { currentMonthIso, formatMonth } from "../lib/readDate";
import { MonthYearPicker } from "./MonthYearPicker";

const SOURCE_LABEL: Record<BookSource, string> = {
  isbn: "Escaneo de ISBN",
  búsqueda: "Búsqueda por título",
  manual: "Carga manual",
  visión: "Foto de portada",
  epub: "Importado de EPUB",
};

function formatDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
}

interface Props {
  book: Book;
  /** Marcar como leído exige mes y año ("YYYY-MM-01"). */
  onMarkRead: (book: Book, readAt: string) => void;
  onSetStatus: (book: Book, status: "quiero leer" | "leyendo") => void;
  onChangeReadDate: (book: Book, readAt: string) => void;
  onDelete: (book: Book) => void;
  onClose: () => void;
}

type Mode = "view" | "markRead" | "editDate";

export function BookDetail({ book, onMarkRead, onSetStatus, onChangeReadDate, onDelete, onClose }: Props) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmAt = useRef(0);
  const onDeleteClick = () => {
    if (!confirmDelete) {
      confirmAt.current = Date.now();
      setConfirmDelete(true);
    } else if (Date.now() - confirmAt.current > 450) {
      // El pequeño retraso evita borrar por un doble toque sobre la papelera.
      dismiss(() => onDelete(book));
    }
  };
  const [mode, setMode] = useState<Mode>("view");
  const [closing, setClosing] = useState(false);

  // Cierra con animación de bajada y recién después avisa al padre.
  const dismiss = (then: () => void) => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(then, 220);
  };
  const close = () => dismiss(onClose);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // Por defecto, el mes y el año actuales.
  const [pickedDate, setPickedDate] = useState(currentMonthIso());

  const added = formatDate(book.addedAt);
  const rows: { label: string; value: string }[] = [
    book.readAt ? { label: "Leído en", value: formatMonth(book.readAt) } : null,
    book.isbn ? { label: "ISBN", value: book.isbn } : null,
    book.publisher ? { label: "Editorial", value: book.publisher } : null,
    book.pages ? { label: "Páginas", value: String(book.pages) } : null,
    { label: "Formato", value: book.format },
    { label: "Origen", value: SOURCE_LABEL[book.source] },
    added ? { label: "Agregado", value: added } : null,
  ].filter((r): r is { label: string; value: string } => r !== null);

  const startMarkRead = () => {
    setPickedDate(currentMonthIso());
    setMode("markRead");
  };
  const startEditDate = () => {
    setPickedDate(book.readAt ?? currentMonthIso());
    setMode("editDate");
  };
  const confirmDate = () => {
    if (mode === "markRead") onMarkRead(book, pickedDate);
    else onChangeReadDate(book, pickedDate);
    setMode("view");
  };

  return (
    <div className={`overlay${closing ? " closing" : ""}`} onClick={close}>
      <div
        className="detail book-detail"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={book.title}
      >
        <button className="icon-btn" onClick={close} aria-label="Cerrar">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="detail-head">
          {book.cover && !coverFailed ? (
            <img
              className="detail-cover"
              src={book.cover}
              alt={`Portada de ${book.title}`}
              onError={() => setCoverFailed(true)}
            />
          ) : (
            <div className="detail-cover detail-cover-empty" aria-hidden="true">
              {book.title.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="detail-title">
            <h2>{book.title}</h2>
            <p className="authors">{book.authors.join(", ") || "Autor desconocido"}</p>
            <p className="badges">
              <span className={`badge ${book.status === "leído" ? "read" : book.status === "leyendo" ? "reading" : "want"}`}>
                {book.status === "quiero leer" ? "♥ quiero leer" : book.status === "leyendo" ? "⌛ leyendo" : "leído"}
              </span>
            </p>
          </div>
        </div>

        <dl className="detail-facts">
          {rows.map((r) => (
            <div key={r.label} className={r.label === "Leído en" && mode === "editDate" ? "span-all" : undefined}>
              <dt>
                {r.label}
                {r.label === "Leído en" && mode !== "editDate" && (
                  <button className="edit-date" onClick={startEditDate} aria-label="Cambiar fecha de lectura" title="Cambiar fecha">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                    </svg>
                  </button>
                )}
              </dt>
              {r.label === "Leído en" && mode === "editDate" ? (
                <dd className="inline-edit">
                  <MonthYearPicker compact value={pickedDate} onChange={setPickedDate} label="Fecha de lectura" />
                  <button className="icon-btn ok" onClick={confirmDate} aria-label="Guardar fecha" title="Guardar">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
                  </button>
                  <button className="icon-btn" onClick={() => setMode("view")} aria-label="Cancelar" title="Cancelar">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </dd>
              ) : (
                <dd>{r.value}</dd>
              )}
            </div>
          ))}
        </dl>

        {mode === "markRead" ? (
          <div className="date-step">
            <MonthYearPicker
              value={pickedDate}
              onChange={setPickedDate}
              label="¿Cuándo lo leíste? (obligatorio)"
            />
            <div className="detail-actions">
              <button className="close" onClick={confirmDate}>
                Marcar como leído
              </button>
              <button className="link muted" onClick={() => setMode("view")}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="detail-actions">
            {book.status === "quiero leer" && (
              <>
                <button className="close" onClick={() => onSetStatus(book, "leyendo")}>
                  Empezar a leer
                </button>
                <button className="link" onClick={startMarkRead}>
                  Ya lo leí
                </button>
              </>
            )}
            {book.status === "leyendo" && (
              <>
                <button className="close" onClick={startMarkRead}>
                  Marcar como leído
                </button>
                <button className="link" onClick={() => onSetStatus(book, "quiero leer")}>
                  Quiero leer
                </button>
              </>
            )}
            {book.status === "leído" && (
              <>
                <button className="close" onClick={() => onSetStatus(book, "leyendo")}>
                  Pasar a leyendo
                </button>
                <button className="link" onClick={() => onSetStatus(book, "quiero leer")}>
                  Quiero leer
                </button>
              </>
            )}
            <div className={`del-zone${confirmDelete ? " confirm" : ""}`}>
              <button
                className="no-btn"
                onClick={() => setConfirmDelete(false)}
                disabled={!confirmDelete}
                tabIndex={confirmDelete ? 0 : -1}
                aria-label="No eliminar"
              >
                no
              </button>
              <button
                className="del-btn"
                onClick={onDeleteClick}
                aria-label={confirmDelete ? "Sí, eliminar" : "Eliminar libro"}
                title={confirmDelete ? "Sí, eliminar" : "Eliminar"}
              >
                <svg className="del-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
                <span className="del-yes" aria-hidden="true">Sí</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
