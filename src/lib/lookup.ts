import type { Book } from "../types";

export type BookDraft = Omit<Book, "id">;

/** Deja solo dígitos (y X final) y valida largo y dígito verificador. */
export function normalizeIsbn(raw: string): string | null {
  const s = raw.replace(/[\s-]/g, "").toUpperCase();

  if (/^\d{13}$/.test(s)) {
    const sum = [...s.slice(0, 12)].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === Number(s[12]) ? s : null;
  }
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s.slice(0, 9)].reduce((acc, d, i) => acc + Number(d) * (10 - i), 0);
    const check = (11 - (sum % 11)) % 11;
    return (check === 10 ? "X" : String(check)) === s[9] ? s : null;
  }
  return null;
}

const TIMEOUT_MS = 8000;

async function getJson(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

const httpsCover = (url?: string) => url?.replace(/^http:/, "https:").replace("&edge=curl", "");

async function fromGoogleBooks(isbn: string): Promise<BookDraft | null> {
  const data = await getJson(
    `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&maxResults=1`,
  );
  const v = data?.items?.[0]?.volumeInfo;
  if (!v?.title) return null;
  return {
    title: v.subtitle ? `${v.title}: ${v.subtitle}` : v.title,
    authors: v.authors ?? [],
    status: "quiero leer",
    format: "físico",
    source: "isbn",
    isbn,
    cover: httpsCover(v.imageLinks?.thumbnail),
    pages: v.pageCount || undefined,
    publisher: v.publisher,
  };
}

async function fromOpenLibrary(isbn: string): Promise<BookDraft | null> {
  const data = await getJson(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
  );
  const v = data?.[`ISBN:${isbn}`];
  if (!v?.title) return null;
  return {
    title: v.subtitle ? `${v.title}: ${v.subtitle}` : v.title,
    authors: (v.authors ?? []).map((a: { name: string }) => a.name),
    status: "quiero leer",
    format: "físico",
    source: "isbn",
    isbn,
    cover: v.cover?.medium ?? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`,
    pages: v.number_of_pages || undefined,
    publisher: v.publishers?.[0]?.name,
  };
}

export interface SearchResult {
  key: string;
  year?: number;
  draft: BookDraft;
}

/** Elige un ISBN-13 válido (mejor) o ISBN-10 de la lista de ediciones. */
function pickIsbn(list: unknown): string | undefined {
  if (!Array.isArray(list)) return undefined;
  const valid = list.map((i) => normalizeIsbn(String(i))).filter((i): i is string => !!i);
  return valid.find((i) => i.length === 13) ?? valid[0];
}

async function searchOpenLibrary(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const url =
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=10` +
    `&fields=key,title,subtitle,author_name,cover_i,first_publish_year,isbn,number_of_pages_median,publisher,edition_count`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Open Library respondió ${res.status}`);
  const data = await res.json();

  // Open Library mezcla libros con estudios sobre ellos. Se mantiene el orden por relevancia,
  // pero suben los que tienen portada, ISBN y varias ediciones (suelen ser el libro real).
  const quality = (d: any) =>
    (d.cover_i ? 2 : 0) + (Array.isArray(d.isbn) && d.isbn.length ? 1 : 0) + (d.edition_count >= 3 ? 1 : 0);
  const docs = (data.docs ?? [])
    .filter((d: { title?: string }) => d.title)
    .map((d: any, i: number) => ({ d, i }))
    .sort((a: any, b: any) => quality(b.d) - quality(a.d) || a.i - b.i)
    .map((x: any) => x.d);

  return docs.map((d: any): SearchResult => ({
      key: d.key,
      year: d.first_publish_year,
      draft: {
        title: d.subtitle ? `${d.title}: ${d.subtitle}` : d.title,
        authors: d.author_name ?? [],
        status: "quiero leer",
        format: "físico",
        source: "búsqueda",
        isbn: pickIsbn(d.isbn),
        cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
        pages: d.number_of_pages_median || undefined,
        publisher: d.publisher?.[0],
      },
    }));
}

async function searchGoogleBooks(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const res = await fetch(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=10&printType=books`,
    { signal },
  );
  if (!res.ok) throw new Error(`Google Books respondió ${res.status}`);
  const data = await res.json();
  return (data.items ?? [])
    .filter((it: any) => it.volumeInfo?.title)
    .map((it: any): SearchResult => {
      const v = it.volumeInfo;
      const ids: string[] = (v.industryIdentifiers ?? []).map((i: { identifier: string }) => i.identifier);
      return {
        key: it.id,
        year: Number.parseInt(v.publishedDate, 10) || undefined,
        draft: {
          title: v.subtitle ? `${v.title}: ${v.subtitle}` : v.title,
          authors: v.authors ?? [],
          status: "quiero leer",
          format: "físico",
          source: "búsqueda",
          isbn: pickIsbn(ids),
          cover: httpsCover(v.imageLinks?.thumbnail),
          pages: v.pageCount || undefined,
          publisher: v.publisher,
        },
      };
    });
}

/** Busca por título y/o autor. Open Library primero; si falla o no trae nada, Google Books. */
export async function searchBooks(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  let openLibraryOk = false;
  try {
    const ol = await searchOpenLibrary(query, signal);
    if (ol.length) return ol;
    openLibraryOk = true; // respondió bien, solo que sin resultados
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  try {
    return await searchGoogleBooks(query, signal);
  } catch (e) {
    // Si Open Library ya contestó "sin resultados", un fallo del respaldo no es un error del usuario.
    if (openLibraryOk && !signal?.aborted) return [];
    throw e;
  }
}

/**
 * Busca el libro por ISBN: Open Library primero (sin cuota) y Google Books como respaldo.
 * Google Books sin API key comparte una cuota diaria global que suele agotarse (error 429).
 */
export async function lookupIsbn(isbn: string): Promise<BookDraft | null> {
  return (await fromOpenLibrary(isbn)) ?? (await fromGoogleBooks(isbn));
}
