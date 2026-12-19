alter table public.profile
  add column recording_retention_days integer not null default 30
  check (recording_retention_days in (0, 7, 30, 90));

comment on column public.profile.recording_retention_days is
  'Số ngày giữ bản ghi giọng nói (0 = không lưu, mặc định 30 ngày).';

alter table public.speech_attempt
  add column audio_expires_at timestamptz;

alter table public.speech_attempt
  add constraint speech_attempt_audio_expires_check
  check (audio_path is not null or audio_expires_at is null);

create index speech_attempt_audio_expires_idx
  on public.speech_attempt (audio_expires_at)
  where audio_path is not null and audio_expires_at is not null;

comment on column public.speech_attempt.audio_expires_at is
  'Thời điểm hết hạn lưu file audio trong kho recordings; null khi không lưu file.';
