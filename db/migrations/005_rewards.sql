-- Цель дня ученика: 25, 50 или 100 ⭐. Ученик выбирает сам, сначала — 50.
alter table students add column daily_goal smallint not null default 50 check (daily_goal in (25, 50, 100));

-- Награды: опыт ⭐ и монеты 🪙. Одна строка — одна награда. Начисляет только сервер.
-- key у ученика не повторяется, поэтому одну и ту же награду нельзя получить дважды:
--   word:<книга>:<юнит>:<слово>           новое слово, +5 ⭐
--   repeat:<день>:<книга>:<юнит>:<слово>  слово выучено повторно, +1 ⭐ (не больше 20 ⭐ в день)
--   unit:<книга>:<юнит>                   юнит выучен, +3 🪙
--   review:<книга>:<юнит>:<номер>         повторение в боте, +1 ⭐ за правильный ответ и +1 🪙
--   closed:<книга>:<юнит>                 юнит закрыт (все 5 повторений), +5 🪙
--   level:<уровень>                       новый уровень, +2 🪙
--   goal:<день>                           цель дня выполнена, +1 🪙 и бонус 5/10/20 ⭐
--   streak:<дней>:<начало серии>          серия 7/30/100 дней, +5/+15/+50 🪙
create table rewards (
  telegram_id bigint not null references students (telegram_id) on delete cascade,
  key         text not null,
  day         date not null,              -- день по Ташкенту
  xp          integer not null default 0,
  coins       integer not null default 0,
  created_at  timestamptz not null default now(),
  primary key (telegram_id, key)
);
create index rewards_by_day on rewards (telegram_id, day);

-- Учёба по дням (по Ташкенту). Из неё считается серия 🔥.
-- День засчитан, если выучено хотя бы 5 слов, выучен юнит или пройдено повторение в боте.
create table daily_activity (
  telegram_id bigint not null references students (telegram_id) on delete cascade,
  day         date not null,
  words       integer not null default 0,  -- выучено слов (новых и повторённых)
  units       integer not null default 0,  -- выучено юнитов целиком
  reviews     integer not null default 0,  -- пройдено повторений в боте
  primary key (telegram_id, day)
);
