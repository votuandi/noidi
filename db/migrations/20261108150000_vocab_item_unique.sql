alter table public.vocab_item add constraint vocab_item_term_length check (char_length(term) <= 60);
alter table public.vocab_item add constraint vocab_item_user_lesson_term_key unique (user_id, lesson_id, term);
