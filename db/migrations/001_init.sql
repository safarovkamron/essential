-- Ученики. Запись появляется автоматически, когда ученик впервые открывает приложение.
create table students (
  telegram_id     bigint primary key,
  first_name      text not null,
  last_name       text,
  username        text,
  lang            text check (lang in ('uz', 'ru')),
  lang_updated_at timestamptz,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now()
);

-- Выученные слова: одна строка — одно слово, которое ученик выучил.
-- mistakes — сколько ошибок ученик сделал в этом слове, пока учил его.
create table word_progress (
  telegram_id bigint not null references students (telegram_id) on delete cascade,
  book        smallint not null,
  unit        smallint not null,
  word        text not null,
  mistakes    integer not null default 0,
  learned_at  timestamptz not null default now(),
  primary key (telegram_id, book, unit, word)
);

-- Сводка для учителя. В Neon откройте SQL Editor и выполните:
--   select * from student_summary;
create view student_summary as
select
  s.telegram_id,
  s.first_name,
  s.last_name,
  s.username,
  s.lang,
  count(p.word) as words_learned,
  coalesce(sum(p.mistakes), 0) as mistakes,
  s.last_seen_at
from students s
left join word_progress p on p.telegram_id = s.telegram_id
group by s.telegram_id
order by s.last_seen_at desc;
