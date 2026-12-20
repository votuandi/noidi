-- Cài đặt mở khóa chế độ Shadow không chữ trên hồ sơ người học.
alter table public.profile
  add column shadow_blind_require_pass boolean not null default true;

comment on column public.profile.shadow_blind_require_pass is
  'Khi true (mặc định), chế độ Shadow không chữ chỉ mở sau khi đạt ít nhất 1 lần Shadow có chữ (>= 75) trong bài.';
