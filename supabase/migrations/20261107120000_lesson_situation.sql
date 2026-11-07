-- E02-US02: tình huống ngắn bằng tiếng Việt cho thẻ bài trong Thư viện.
alter table public.lesson
  add column situation text check (char_length(situation) between 1 and 160);

comment on column public.lesson.situation is 'Tình huống tiếng Việt (1–160 ký tự) hiện trên thẻ Thư viện; null thì thẻ ẩn dòng này.';
