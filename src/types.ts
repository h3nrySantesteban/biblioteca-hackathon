export type BookFormat = "físico" | "ebook" | "audiolibro";
export type BookStatus = "leído" | "quiero leer";
export type BookSource = "isbn" | "búsqueda" | "manual" | "visión";

export interface Book {
  id: string;
  title: string;
  authors: string[];
  status: BookStatus;
  format: BookFormat;
  source: BookSource;
  isbn?: string;
  cover?: string;
  pages?: number;
  publisher?: string;
  /** Fecha de alta (ISO), la completa la base de datos. */
  addedAt?: string;
}
