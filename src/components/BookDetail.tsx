import { useState } from "react";
import type { Book, BookSource } from "../types";
import { currentMonthIso, formatMonth } from "../lib/readDate";
import { MonthYearPicker } from "./MonthYearPicker";

const SOURCE_LABEL: Record<BookSource, string> = {
  isbn: "Escaneo de ISBN",
  búsqueda: "Búsqueda por título",
  manual: "Carga manual",
  visión: "Foto de portada",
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
  onMarkWant: (book: Book) => void;
  onChangeReadDate: (book: Book, readAt: string) => void;
  onDelete: (book: Book) => void;
  onClose: () => void;
}

type Mode = "view" | "markRead" | "editDate";

export function BookDetail({ book, onMarkRead, onMarkWant, onChangeReadDate, onDelete, onClose }: Props) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mode, setMode] = useState<Mode>("view");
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
    <div className="overlay" onClick={onClose}>
      <div
        className="detail book-detail"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={book.title}
      >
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
              <span className={`badge ${book.status === "leído" ? "read" : "want"}`}>
                {book.status === "quiero leer" ? "♥ quiero leer" : "leído"}
              </span>
            </p>
          </div>
        </div>

        <dl className="detail-facts">
          {rows.map((r) => (
            <div key={r.label}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>

        {mode !== "view" ? (
          <div className="date-step">
            <MonthYearPicker
              value={pickedDate}
              onChange={setPickedDate}
              label={mode === "markRead" ? "¿Cuándo lo leíste? (obligatorio)" : "Cambiar fecha de lectura"}
            />
            <div className="detail-actions">
              <button className="close" onClick={confirmDate}>
                {mode === "markRead" ? "Marcar como leído" : "Guardar fecha"}
              </button>
              <button className="link muted" onClick={() => setMode("view")}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="detail-actions">
            {book.status === "leído" ? (
              <button className="close" onClick={() => onMarkWant(book)}>
                Pasar a quiero leer
              </button>
            ) : (
              <button className="close" onClick={startMarkRead}>
                Marcar como leído
              </button>
            )}
            {book.status === "leído" && (
              <button className="link" onClick={startEditDate}>
                Cambiar fecha
              </button>
            )}
            {confirmDelete ? (
              <>
                <button className="link danger" onClick={() => onDelete(book)}>
                  Sí, eliminar
                </button>
                <button className="link muted" onClick={() => setConfirmDelete(false)}>
                  No
                </button>
              </>
            ) : (
              <>
                <button className="link" onClick={() => setConfirmDelete(true)}>
                  Eliminar
                </button>
                <button className="link muted" onClick={onClose}>
                  Cerrar
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
