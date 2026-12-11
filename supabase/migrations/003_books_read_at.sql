-- Fecha de lectura (mes y año): se guarda como el primer día del mes.
alter table public.books add column read_at date;

-- Los libros ya marcados como leídos reciben el mes en que se cargaron.
update public.books
set read_at = date_trunc('month', created_at)::date
where status = 'leído' and read_at is null;

-- Un libro leído siempre tiene fecha; uno por leer nunca la tiene.
alter table public.books
  add constraint books_read_at_consistent check ((status = 'leído') = (read_at is not null)),
  add constraint books_read_at_first_day check (read_at is null or extract(day from read_at) = 1);
