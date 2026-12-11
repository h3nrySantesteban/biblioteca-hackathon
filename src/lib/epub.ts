import { unzipSync, strFromU8 } from "fflate";
import { normalizeIsbn, searchBooks, type BookDraft } from "./lookup";

export interface EpubMeta {
  title: string;
  authors: string[];
  publisher?: string;
  isbn?: string;
}

const MAX_BYTES = 150 * 1024 * 1024;

const xml = (text: string) => new DOMParser().parseFromString(text, "application/xml");
const byLocal = (doc: Document, name: string) =>
  Array.from(doc.getElementsByTagNameNS("*", name)).map((e) => (e.textContent ?? "").trim()).filter(Boolean);

/** Lee los metadatos de un .epub (zip con un content.opf). Todo ocurre en el navegador. */
export async function readEpub(file: File): Promise<EpubMeta> {
  if (file.size > MAX_BYTES) throw new Error("Archivo demasiado grande");
  const data = new Uint8Array(await file.arrayBuffer());
  try {
    return parse(file, data);
  } catch (e) {
    throw new Error(e instanceof Error && /^(No es|EPUB sin)/.test(e.message) ? e.message : "No es un EPUB válido");
  }
}

function parse(file: File, data: Uint8Array): EpubMeta {

  // Solo se descomprimen los archivos de metadatos, no el libro entero.
  let files = unzipSync(data, { filter: (f) => f.name === "META-INF/container.xml" });
  const container = files["META-INF/container.xml"];
  if (!container) throw new Error("No es un EPUB válido");
  const opfPath = xml(strFromU8(container)).getElementsByTagNameNS("*", "rootfile")[0]?.getAttribute("full-path");
  if (!opfPath) throw new Error("EPUB sin content.opf");

  files = unzipSync(data, { filter: (f) => f.name === opfPath });
  const opf = files[opfPath];
  if (!opf) throw new Error("EPUB sin content.opf");
  const doc = xml(strFromU8(opf));

  const title = byLocal(doc, "title")[0] ?? file.name.replace(/\.epub$/i, "");
  const authors = byLocal(doc, "creator")
    .flatMap((a) => a.split(/\s*(?:;| & | y )\s*/))
    .map((a) => a.replace(/^([^,]+),\s*(.+)$/, "$2 $1")) // "Cortázar, Julio" → "Julio Cortázar"
    .filter(Boolean);
  const isbn = byLocal(doc, "identifier")
    .map((i) => normalizeIsbn(i.replace(/^urn:isbn:/i, "")))
    .find((i): i is string => !!i);

  return { title, authors, publisher: byLocal(doc, "publisher")[0], isbn };
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Clave para detectar duplicados: título + primer autor. */
export const bookKey = (title: string, authors: string[]) => `${norm(title)}|${norm(authors[0] ?? "")}`;

/** Completa portada, ISBN y páginas buscando en Open Library / Google Books. Nunca falla. */
export async function enrich(meta: EpubMeta): Promise<Pick<BookDraft, "isbn" | "cover" | "pages" | "publisher">> {
  const fallback = {
    isbn: meta.isbn,
    publisher: meta.publisher,
    cover: meta.isbn ? `https://covers.openlibrary.org/b/isbn/${meta.isbn}-M.jpg?default=false` : undefined,
    pages: undefined as number | undefined,
  };
  if (meta.isbn) return fallback;
  try {
    const results = await searchBooks(`${meta.title} ${meta.authors[0] ?? ""}`.trim());
    const t = norm(meta.title);
    const hit = results.find((r) => {
      const rt = norm(r.draft.title);
      return rt === t || rt.startsWith(t) || t.startsWith(rt);
    });
    if (!hit) return fallback;
    const d = hit.draft;
    return { isbn: d.isbn, cover: d.cover, pages: d.pages, publisher: meta.publisher ?? d.publisher };
  } catch {
    return fallback;
  }
}
