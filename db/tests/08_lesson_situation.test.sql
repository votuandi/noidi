begin;
select plan(3);

select ok((select situation is not null from public.lesson where slug = 'standup-delay-b1'), 'Seed có tình huống');
select throws_ok($$update public.lesson set situation = '' where slug = 'standup-delay-b1'$$, '23514', null, 'Không nhận tình huống rỗng');
select throws_ok($$update public.lesson set situation = repeat('a', 161) where slug = 'standup-delay-b1'$$, '23514', null, 'Không nhận tình huống quá 160 ký tự');

select * from finish();
rollback;
