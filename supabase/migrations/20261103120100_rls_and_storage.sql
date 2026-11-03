-- E00-US03 · Chính sách RLS cho mọi bảng và cho Storage.
-- Nguyên tắc:
--   * Bài học (lesson, lesson_content): anon + authenticated chỉ đọc bài published. Ghi: chỉ service role.
--   * vn_error_rule: ai cũng đọc. Ghi: chỉ service role.
--   * Dữ liệu người dùng: authenticated chỉ thao tác dòng có user_id = auth.uid(); anon không có quyền.
--   * service role bỏ qua RLS (pipeline, server).

-- Bài học --------------------------------------------------------------------

create policy "lesson: đọc bài published" on public.lesson
  for select to anon, authenticated
  using (status = 'published');

create policy "lesson_content: đọc nội dung bài published" on public.lesson_content
  for select to anon, authenticated
  using (exists (
    select 1 from public.lesson l
    where l.id = lesson_content.lesson_id and l.status = 'published'
  ));

create policy "vn_error_rule: ai cũng đọc" on public.vn_error_rule
  for select to anon, authenticated
  using (true);

-- Dữ liệu người dùng: đủ bốn thao tác cho chủ nhân -----------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'profile', 'lesson_progress', 'test_attempt', 'summary_attempt', 'speech_attempt',
    'phoneme_stat', 'vocab_item', 'daily_activity'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t || ': chủ nhân đọc', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      t || ': chủ nhân thêm', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || ': chủ nhân sửa', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      t || ': chủ nhân xóa', t);
  end loop;
end;
$$;

-- Báo chấm sai: chỉ đọc và thêm, chỉ cho lượt chấm của chính mình -----------------

create policy "score_report: chủ nhân đọc" on public.score_report
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "score_report: chủ nhân thêm" on public.score_report
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.speech_attempt a
      where a.id = score_report.attempt_id and a.user_id = (select auth.uid())
    )
  );

-- Storage ----------------------------------------------------------------------
-- Bucket khai báo ở đây (ngoài supabase/config.toml) để staging/production có cùng bucket khi áp migration.
-- `lessons`: công khai, đọc qua URL public/CDN, không cần policy select; chỉ service role ghi.
-- `recordings`: riêng tư; object nằm ở "<user_id>/<tên file>"; chủ nhân thêm, đọc (để tạo URL ký), xóa.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('lessons', 'lessons', true, 52428800, array['audio/mp4', 'video/mp4', 'application/json']),
  ('recordings', 'recordings', false, 10485760, array['audio/wav'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "recordings: chủ nhân thêm" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "recordings: chủ nhân đọc" on storage.objects
  for select to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "recordings: chủ nhân xóa" on storage.objects
  for delete to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
