-- Nuevo estado: leyendo.
alter table public.books drop constraint books_status_check;
alter table public.books add constraint books_status_check check (status in ('leído','quiero leer','leyendo'));
