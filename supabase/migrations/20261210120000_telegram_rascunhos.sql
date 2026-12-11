alter table programas
  add column if not exists publicado boolean not null default true,
  add column if not exists arquivo_path text,
  add column if not exists tamanho bigint,
  add column if not exists telegram_unique_id text unique;

drop policy if exists "Leitura publica" on programas;
create policy "Leitura publica" on programas for select using (publicado);

insert into storage.buckets (id, name, public)
values ('programas', 'programas', true)
on conflict (id) do nothing;