import { supabase } from "./supabase";
import type { Book, BookStatus } from "../types";
import { currentMonthIso } from "./readDate";

interface BookRow {
  id: string;
  title: string;
  authors: string[];
  status: Book["status"];
  format: Book["format"];
  source: Book["source"];
  isbn: string | null;
  cover: string | null;
  pages: number | null;
  publisher: string | null;
  read_at: string | null;
  created_at: string;
}

const COLUMNS = "id,title,authors,status,format,source,isbn,cover,pages,publisher,read_at,created_at";

const fromRow = (r: BookRow): Book => ({
  id: r.id,
  title: r.title,
  authors: r.authors,
  status: r.status,
  format: r.format,
  source: r.source,
  isbn: r.isbn ?? undefined,
  cover: r.cover ?? undefined,
  pages: r.pages ?? undefined,
  publisher: r.publisher ?? undefined,
  readAt: r.read_at ?? undefined,
  addedAt: r.created_at,
});

// `user_id` lo completa la base (auth.uid()), y RLS limita todo al usuario actual.
const toRow = (b: Omit<Book, "id">) => ({
  title: b.title,
  authors: b.authors,
  status: b.status,
  format: b.format,
  source: b.source,
  isbn: b.isbn ?? null,
  cover: b.cover ?? null,
  pages: b.pages ?? null,
  publisher: b.publisher ?? null,
  // La base exige fecha si el libro está leído (y la prohíbe si no): por defecto, el mes actual.
  read_at: b.status === "leído" ? (b.readAt ?? currentMonthIso()) : null,
});

export async function fetchBooks(): Promise<Book[]> {
  const { data, error } = await supabase
    .from("books")
    .select(COLUMNS)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as BookRow[]).map(fromRow);
}

export async function insertBooks(books: Omit<Book, "id">[]): Promise<Book[]> {
  const { data, error } = await supabase
    .from("books")
    .insert(books.map(toRow))
    .select(COLUMNS);
  if (error) throw error;
  return (data as BookRow[]).map(fromRow);
}

/** Cambia el estado. Un libro "leído" requiere mes y año de lectura; "quiero leer" la borra. */
export async function updateBookStatus(
  id: string,
  status: BookStatus,
  readAt?: string,
): Promise<void> {
  if (status === "leído" && !readAt) throw new Error("Falta la fecha de lectura (mes y año).");
  const { error } = await supabase
    .from("books")
    .update({ status, read_at: status === "leído" ? readAt : null })
    .eq("id", id);
  if (error) throw error;
}

export async function updateReadDate(id: string, readAt: string): Promise<void> {
  const { error } = await supabase.from("books").update({ read_at: readAt }).eq("id", id);
  if (error) throw error;
}

export async function deleteBook(id: string): Promise<void> {
  const { error } = await supabase.from("books").delete().eq("id", id);
  if (error) throw error;
}
