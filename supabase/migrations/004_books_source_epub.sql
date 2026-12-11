-- Nuevo origen de carga: importación de archivos EPUB.
alter table public.books drop constraint books_source_check;
alter table public.books add constraint books_source_check check (source in ('isbn','búsqueda','manual','visión','epub'));
