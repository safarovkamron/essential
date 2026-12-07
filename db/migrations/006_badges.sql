-- Значки. Сами значки хранятся в таблице rewards с ключами badge:<значок>:<ступень>:<номер>
-- (например, badge:owl::2026-12-08 или badge:vocab:100:), здесь — то, что нужно для их подсчёта.
alter table students
  add column worn_badge      text,                        -- значок, который ученик «носит» (рядом с именем)
  add column typing_streak   smallint not null default 0, -- слов подряд без ошибок при вводе («Грамотей»)
  add column perfect_reviews smallint not null default 0; -- повторений подряд на 5 из 5 («Отличник»)

-- Сколько ошибок было, когда ученик выучил юнит в первый раз («Работа над ошибками»).
create table first_learning (
  telegram_id bigint not null references students (telegram_id) on delete cascade,
  book        smallint not null,
  unit        smallint not null,
  mistakes    integer not null,
  learned_at  timestamptz not null default now(),
  primary key (telegram_id, book, unit)
);
