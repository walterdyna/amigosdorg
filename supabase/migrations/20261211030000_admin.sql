drop policy if exists "Admin le tudo" on programas;
drop policy if exists "Admin edita" on programas;
drop policy if exists "Admin apaga" on programas;
create policy "Admin le tudo" on programas for select to authenticated using ((auth.jwt()->>'email') = 'alexdyna@gmail.com');
create policy "Admin edita" on programas for update to authenticated using ((auth.jwt()->>'email') = 'alexdyna@gmail.com') with check ((auth.jwt()->>'email') = 'alexdyna@gmail.com');
create policy "Admin apaga" on programas for delete to authenticated using ((auth.jwt()->>'email') = 'alexdyna@gmail.com');