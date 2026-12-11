import { useRef, useState } from "react";
import type { Book, BookStatus } from "../types";
import { bookKey, enrich, readEpub, type EpubMeta } from "../lib/epub";
import { insertBooks } from "../lib/books";
import { supabase } from "../lib/supabase";
import { currentMonthIso } from "../lib/readDate";
import { MonthYearPicker } from "./MonthYearPicker";

interface Item {
  id: number;
  file: string;
  meta?: EpubMeta;
  extra?: { isbn?: string; cover?: string; pages?: number; publisher?: string };
  error?: string;
  duplicate: boolean;
  selected: boolean;
}

interface Props {
  existing: Book[];
  onImported: (books: Book[]) => void;
  onClose: () => void;
}

const CONCURRENCY = 3;
const CHUNK = 50;

export function ImportEpubModal({ existing, onImported, onClose }: Props) {
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState<"pick" | "reading" | "review" | "saving">("pick");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [status, setStatus] = useState<BookStatus>("leído");
  const [readAt, setReadAt] = useState(currentMonthIso());
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const existingIsbns = new Set(existing.flatMap((b) => (b.isbn ? [b.isbn] : [])));
  const existingKeys = new Set(existing.map((b) => bookKey(b.title, b.authors)));

  const handleFiles = async (list: FileList | File[]) => {
    const files = Array.from(list).filter((f) => /\.epub$/i.test(f.name));
    if (!files.length) {
      setError("Elegí archivos con extensión .epub.");
      return;
    }
    setError(null);
    setPhase("reading");
    setProgress({ done: 0, total: files.length });

    const seen = new Set<string>();
    const results: Item[] = new Array(files.length);
    let next = 0;
    let done = 0;

    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        const file = files[i];
        const item: Item = { id: i, file: file.name, duplicate: false, selected: true };
        try {
          const meta = await readEpub(file);
          const extra = await enrich(meta);
          item.meta = meta;
          item.extra = extra;
          item.duplicate =
            (!!extra.isbn && existingIsbns.has(extra.isbn)) || existingKeys.has(bookKey(meta.title, meta.authors));
        } catch (e) {
          item.error = e instanceof Error ? e.message : "No se pudo leer";
          item.selected = false;
        }
        results[i] = item;
        setProgress({ done: ++done, total: files.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, worker));

    // Duplicados dentro del propio lote: se queda el primero.
    for (const it of results) {
      if (!it.meta) continue;
      const k = bookKey(it.meta.title, it.meta.authors);
      if (seen.has(k)) it.duplicate = true;
      seen.add(k);
      if (it.duplicate) it.selected = false;
    }
    setItems(results);
    setPhase("review");
  };

  const toggle = (id: number) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, selected: !it.selected } : it)));

  const chosen = items.filter((it) => it.selected && it.meta);

  const save = async () => {
    setPhase("saving");
    setError(null);
    // Las portadas que traen los EPUB se suben al almacenamiento propio (carpeta del usuario).
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id;
    const covers = new Map<number, string>();
    if (uid) {
      for (const it of chosen) {
        const blob = it.meta?.coverBlob;
        if (!blob) continue;
        const path = `${uid}/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await supabase.storage.from("covers").upload(path, blob, { contentType: "image/jpeg" });
        if (!upErr) covers.set(it.id, supabase.storage.from("covers").getPublicUrl(path).data.publicUrl);
      }
    }
    const drafts = chosen.map((it) => ({
      title: it.meta!.title.slice(0, 300),
      authors: it.meta!.authors.slice(0, 20),
      status,
      format: "ebook" as const,
      source: "epub" as const,
      isbn: it.extra?.isbn,
      cover: covers.get(it.id) ?? it.extra?.cover,
      pages: it.extra?.pages,
      publisher: it.extra?.publisher?.slice(0, 200),
      readAt: status === "leído" ? readAt : undefined,
    }));
    const created: Book[] = [];
    try {
      for (let i = 0; i < drafts.length; i += CHUNK) {
        created.push(...(await insertBooks(drafts.slice(i, i + CHUNK))));
      }
      onImported(created);
      onClose();
    } catch (e) {
      // Lo ya guardado se refleja en la estantería aunque el resto falle.
      if (created.length) onImported(created);
      setError(
        (e instanceof Error ? e.message : "No se pudo guardar.") +
          (created.length ? ` Se guardaron ${created.length} de ${drafts.length}.` : ""),
      );
      setPhase("review");
      setItems((prev) => prev.filter((it) => !created.some((c) => c.title === it.meta?.title.slice(0, 300))));
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="detail add-modal import-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Importar EPUBs">
        <h2>Importar EPUBs</h2>

        {phase === "pick" && (
          <>
            <button
              className={`dropzone${dragging ? " drag" : ""}`}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
            >
              <strong>Elegí tus archivos .epub</strong>
              <span>o arrastralos acá. Podés seleccionar muchos a la vez.</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".epub,application/epub+zip"
              multiple
              hidden
              onChange={(e) => e.target.files && handleFiles(e.target.files)}
            />
            <p className="meta">Los archivos se leen en tu dispositivo: no se suben a ningún servidor. Solo se guardan título, autor y portada.</p>
          </>
        )}

        {phase === "reading" && (
          <div className="import-progress" aria-live="polite">
            <progress max={progress.total} value={progress.done} />
            <span>
              Leyendo {progress.done} de {progress.total}…
            </span>
          </div>
        )}

        {(phase === "review" || phase === "saving") && (
          <>
            <ul className="import-list">
              {items.map((it) => (
                <li key={it.id} className={it.error || it.duplicate ? "muted" : ""}>
                  <label>
                    <input
                      type="checkbox"
                      checked={it.selected}
                      disabled={!it.meta || phase === "saving"}
                      onChange={() => toggle(it.id)}
                    />
                    <span className="import-text">
                      <b>{it.meta?.title ?? it.file}</b>
                      <small>
                        {it.error
                          ? it.error
                          : it.duplicate
                            ? "Ya está en tu biblioteca"
                            : it.meta?.authors.join(", ") || "Autor desconocido"}
                      </small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>

            <div className="add-row">
              <label>
                Estado de todos
                <select value={status} onChange={(e) => setStatus(e.target.value as BookStatus)} disabled={phase === "saving"}>
                  <option value="leído">Leído</option>
                  <option value="leyendo">Leyendo</option>
                  <option value="quiero leer">Quiero leer</option>
                </select>
              </label>
            </div>
            {status === "leído" && (
              <MonthYearPicker value={readAt} onChange={setReadAt} label="¿Cuándo los leíste? (después podés cambiar cada uno)" />
            )}

            <div className="detail-actions">
              <button className="close" onClick={save} disabled={!chosen.length || phase === "saving"}>
                {phase === "saving" ? "Guardando…" : `Importar ${chosen.length} ${chosen.length === 1 ? "libro" : "libros"}`}
              </button>
              <button className="link muted" onClick={onClose} disabled={phase === "saving"}>
                Cancelar
              </button>
            </div>
          </>
        )}

        {error && <p className="auth-msg error">{error}</p>}
        {phase === "pick" && (
          <div className="detail-actions">
            <button className="link muted" onClick={onClose}>
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
