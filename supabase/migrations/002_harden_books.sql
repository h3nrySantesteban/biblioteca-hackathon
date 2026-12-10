-- Mínimo privilegio: anon no necesita nada sobre books, y authenticated solo CRUD.
-- (TRUNCATE/TRIGGER/REFERENCES no están cubiertos por RLS.)
revoke all on public.books from anon;
revoke truncate, references, trigger on public.books from authenticated;

-- Límites de tamaño para evitar abuso de almacenamiento.
alter table public.books
  add constraint books_title_len check (char_length(title) between 1 and 300),
  add constraint books_authors_len check (
    cardinality(authors) <= 20 and char_length(array_to_string(authors, ',')) <= 1000
  ),
  add constraint books_isbn_len check (isbn is null or char_length(isbn) <= 20),
  add constraint books_cover_url check (
    cover is null or (char_length(cover) <= 500 and cover ~* '^https://')
  ),
  add constraint books_publisher_len check (publisher is null or char_length(publisher) <= 200),
  add constraint books_pages_max check (pages is null or pages <= 100000);

-- Tope de libros por usuario.
create function public.enforce_book_limit() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.books where user_id = new.user_id) >= 2000 then
    raise exception 'Alcanzaste el límite de 2000 libros por biblioteca'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_book_limit() from public, anon, authenticated;

create trigger books_limit before insert on public.books
  for each row execute function public.enforce_book_limit();
