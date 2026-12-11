export type BookFormat = "físico" | "ebook" | "audiolibro";
export type BookStatus = "leído" | "quiero leer" | "leyendo";
export type BookSource = "isbn" | "búsqueda" | "manual" | "visión" | "epub";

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
  /** Mes y año de lectura ("YYYY-MM-01"). Obligatorio si status es "leído". */
  readAt?: string;
  /** Fecha de alta (ISO), la completa la base de datos. */
  addedAt?: string;
}
