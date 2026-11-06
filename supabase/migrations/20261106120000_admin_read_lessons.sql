-- E01-US08 · Admin CMS đọc mọi bài học (draft, published, archived) qua RLS.
-- Chỉ thêm quyền đọc; ghi bài học vẫn chỉ service role. Policy SELECT cộng dồn (OR) với policy "đọc bài published".
-- is_admin() là security invoker, đọc admin_user qua RLS của chính người gọi; bọc trong (select …) để Postgres tính một lần mỗi câu lệnh.

create policy "lesson: admin đọc mọi bài" on public.lesson
  for select to authenticated
  using ((select public.is_admin()));

create policy "lesson_content: admin đọc mọi nội dung" on public.lesson_content
  for select to authenticated
  using ((select public.is_admin()));
