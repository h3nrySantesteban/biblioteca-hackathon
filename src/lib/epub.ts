import { unzipSync, strFromU8 } from "fflate";
import { normalizeIsbn, searchBooks, type BookDraft } from "./lookup";

export interface EpubMeta {
  title: string;
  authors: string[];
  publisher?: string;
  isbn?: string;
  /** Portada incluida en el archivo, ya reducida a JPEG. */
  coverBlob?: Blob;
}

const MAX_BYTES = 150 * 1024 * 1024;

const xml = (text: string) => new DOMParser().parseFromString(text, "application/xml");
const byLocal = (doc: Document, name: string) =>
  Array.from(doc.getElementsByTagNameNS("*", name)).map((e) => (e.textContent ?? "").trim()).filter(Boolean);

/** Lee los metadatos de un .epub (zip con un content.opf). Todo ocurre en el navegador. */
export async function readEpub(file: File): Promise<EpubMeta> {
  if (file.size > MAX_BYTES) throw new Error("Archivo demasiado grande");
  const data = new Uint8Array(await file.arrayBuffer());
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(file, data);
  } catch (e) {
    throw new Error(e instanceof Error && /^(No es|EPUB sin)/.test(e.message) ? e.message : "No es un EPUB válido");
  }
  const { coverBytes, coverType, ...meta } = parsed;
  const coverBlob = coverBytes ? await shrinkCover(coverBytes, coverType) : undefined;
  return { ...meta, coverBlob };
}

/** Reduce la portada a ~400 px de ancho en JPEG para que pese poco. */
async function shrinkCover(bytes: Uint8Array, type: string): Promise<Blob | undefined> {
  try {
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type }));
    const scale = Math.min(1, 400 / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx || canvas.width < 20) return undefined;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b ?? undefined), "image/jpeg", 0.82));
  } catch {
    return undefined;
  }
}

function parse(file: File, data: Uint8Array) {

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

  // Portada: EPUB3 (properties="cover-image"), EPUB2 (<meta name="cover">) o un ítem llamado "cover".
  const items = Array.from(doc.getElementsByTagNameNS("*", "item"));
  const coverId = Array.from(doc.getElementsByTagNameNS("*", "meta"))
    .find((m) => m.getAttribute("name") === "cover")
    ?.getAttribute("content");
  const isImage = (e: Element) => (e.getAttribute("media-type") ?? "").startsWith("image/");
  const coverItem =
    items.find((e) => (e.getAttribute("properties") ?? "").split(/\s+/).includes("cover-image")) ??
    items.find((e) => e.getAttribute("id") === coverId && isImage(e)) ??
    items.find((e) => isImage(e) && /cover/i.test(`${e.getAttribute("id")} ${e.getAttribute("href")}`));
  let coverBytes: Uint8Array | undefined;
  let coverType = "image/jpeg";
  const href = coverItem?.getAttribute("href");
  if (href) {
    const dir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
    let path = dir + href;
    try {
      path = decodeURI(path);
    } catch {
      /* se usa tal cual */
    }
    path = path.split("/").reduce<string[]>((acc, p) => (p === ".." ? (acc.pop(), acc) : p === "." ? acc : (acc.push(p), acc)), []).join("/");
    const found = unzipSync(data, { filter: (f) => f.name === path && f.originalSize < 8 * 1024 * 1024 });
    coverBytes = found[path];
    coverType = coverItem?.getAttribute("media-type") ?? coverType;
  }

  return { title, authors, publisher: byLocal(doc, "publisher")[0], isbn, coverBytes, coverType };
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
