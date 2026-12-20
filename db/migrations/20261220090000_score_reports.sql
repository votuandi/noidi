-- E06-US04: Mở rộng score_report cho quản trị và siết RLS bản ghi của người học.

alter table public.score_report
  add column status text not null default 'new'
    check (status in ('new', 'reviewed')),
  add column admin_note text
    check (admin_note is null or char_length(admin_note) <= 1000),
  add column reviewed_by uuid references auth.users (id) on delete set null,
  add column reviewed_at timestamptz,
  add column phonemes text[] not null default '{}',
  add constraint score_report_reason_len_check
    check (char_length(btrim(reason)) between 1 and 80),
  add constraint score_report_note_len_check
    check (note is null or char_length(note) <= 500);

create unique index score_report_attempt_user_uidx
  on public.score_report (attempt_id, user_id);
create index score_report_status_created_idx
  on public.score_report (status, created_at desc);
create index score_report_phonemes_gin_idx
  on public.score_report using gin (phonemes);

-- Chỉ cấp quyền UPDATE cho 4 cột quản trị; người học vẫn không có policy UPDATE.
grant update (status, admin_note, reviewed_by, reviewed_at)
  on public.score_report to noidi_app;

-- Siết policy INSERT: người học chỉ được tạo báo cáo mới, không tự điền cột quản trị.
drop policy "score_report: chủ nhân thêm" on public.score_report;
create policy "score_report: chủ nhân thêm" on public.score_report
  for insert to noidi_app
  with check (
    (select auth.uid()) = user_id
    and status = 'new'
    and admin_note is null
    and reviewed_by is null
    and reviewed_at is null
    and exists (
      select 1 from public.speech_attempt a
      where a.id = score_report.attempt_id and a.user_id = (select auth.uid())
    )
  );

create policy "score_report: admin đọc" on public.score_report
  for select to noidi_app
  using ((select public.is_admin()));

create policy "score_report: admin cập nhật" on public.score_report
  for update to noidi_app
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Helper SECURITY DEFINER tránh đệ quy RLS giữa score_report <-> speech_attempt.
-- Chỉ trả true khi phiên hiện tại là admin và attempt_id có ít nhất một score_report.
create or replace function public.speech_attempt_has_score_report(p_attempt_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select public.is_admin())
    and exists (
      select 1 from public.score_report r
      where r.attempt_id = p_attempt_id
    );
$$;

revoke all on function public.speech_attempt_has_score_report(uuid) from public;
grant execute on function public.speech_attempt_has_score_report(uuid) to noidi_app;

-- AC #3: Admin chỉ đọc được speech_attempt có gắn ít nhất một score_report.
create policy "speech_attempt: admin đọc lượt có báo cáo" on public.speech_attempt
  for select to noidi_app
  using (
    (select public.is_admin())
    and public.speech_attempt_has_score_report(id)
  );
