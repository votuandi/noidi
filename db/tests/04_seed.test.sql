begin;
select plan(15);

select results_eq('select slug from public.lesson where status = ''published'' order by slug', $$values ('repeat-on-call-b1'::text), ('standup-delay-b1'::text)$$, 'seed có đúng hai bài published');

-- repeat-on-call-b1
select is((select count(*)::int from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'repeat-on-call-b1'), 1, 'repeat-on-call-b1: có nội dung đúng phiên bản');
select ok((select jsonb_array_length(c.payload->'segments') > 0 from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'repeat-on-call-b1'), 'repeat-on-call-b1: có segments');
select ok((select jsonb_array_length(c.payload->'segments'->0->'words') > 0 from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'repeat-on-call-b1'), 'repeat-on-call-b1: có words');
select ok((select jsonb_array_length(c.payload->'tests'->'mcq') >= 3 from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'repeat-on-call-b1'), 'repeat-on-call-b1: có ít nhất 3 mcq');
select ok((select (c.payload->'tests' ? 'gaps') and (c.payload->'tests' ? 'dictation') and (c.payload->'tests' ? 'summary') from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'repeat-on-call-b1'), 'repeat-on-call-b1: có gaps, dictation, summary');
select is((select media->>'audio' from public.lesson where slug = 'repeat-on-call-b1'), 'repeat-on-call-b1/v1/audio.m4a', 'repeat-on-call-b1: đường dẫn media trong bucket');
select is((select c.payload->>'id' from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'repeat-on-call-b1'), 'repeat-on-call-b1', 'repeat-on-call-b1: payload id khớp slug');

-- standup-delay-b1
select is((select count(*)::int from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'standup-delay-b1'), 1, 'standup-delay-b1: có nội dung đúng phiên bản');
select ok((select jsonb_array_length(c.payload->'segments') > 0 from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'standup-delay-b1'), 'standup-delay-b1: có segments');
select ok((select jsonb_array_length(c.payload->'segments'->0->'words') > 0 from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'standup-delay-b1'), 'standup-delay-b1: có words');
select ok((select jsonb_array_length(c.payload->'tests'->'mcq') >= 3 from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'standup-delay-b1'), 'standup-delay-b1: có ít nhất 3 mcq');
select ok((select (c.payload->'tests' ? 'gaps') and (c.payload->'tests' ? 'dictation') and (c.payload->'tests' ? 'summary') from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'standup-delay-b1'), 'standup-delay-b1: có gaps, dictation, summary');
select is((select media->>'audio' from public.lesson where slug = 'standup-delay-b1'), 'standup-delay-b1/v1/audio.m4a', 'standup-delay-b1: đường dẫn media trong bucket');
select is((select c.payload->>'id' from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = l.version where l.slug = 'standup-delay-b1'), 'standup-delay-b1', 'standup-delay-b1: payload id khớp slug');

select * from finish();
rollback;
