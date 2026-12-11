-- Portadas extraídas de los EPUB: bucket público de lectura; cada usuario solo escribe en su carpeta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "covers: subir en la carpeta propia" on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "covers: borrar de la carpeta propia" on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
