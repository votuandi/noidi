# Postgres local cho NóiĐi: Postgres 17 + pgTAP (test RLS). Production dùng Postgres 17 được quản lý, không cần pgTAP.
FROM postgres:17.11-bookworm
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-17-pgtap \
  && rm -rf /var/lib/apt/lists/*
