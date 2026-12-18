-- Lưu HMAC-SHA256 của IP client (không lưu IP thô) để giới hạn gửi thư đăng nhập theo IP.
alter table auth.email_tokens
  add column request_ip_hash text check (request_ip_hash ~ '^[0-9a-f]{64}$');

create index email_tokens_ip_idx
  on auth.email_tokens (request_ip_hash, created_at desc)
  where request_ip_hash is not null;
