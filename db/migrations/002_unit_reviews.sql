-- Повторение юнитов. Строка появляется, когда ученик выучил все слова юнита.
-- Повторения — через 1, 3, 7, 14 и 30 дней после completed_on (даты по Ташкенту).
-- Пропущенное повторение ждёт, но даты следующих не сдвигаются.
-- После пятого повторения юнит закрыт: stage = 5, closed_at заполнено.
-- Ученик может отключить повторения юнита (disabled_at) и включить снова.
create table unit_reviews (
  telegram_id      bigint not null references students (telegram_id) on delete cascade,
  book             smallint not null,
  unit             smallint not null,
  completed_on     date not null,                -- когда выучены все слова
  stage            smallint not null default 0,  -- сколько повторений уже пройдено (0–5)
  last_review_on   date,                         -- когда ученик последний раз прошёл повторение
  last_reminded_on date,                         -- когда бот последний раз напоминал
  closed_at        timestamptz,                  -- когда юнит закрыт
  disabled_at      timestamptz,                  -- ученик отключил повторения (бот не напоминает)
  primary key (telegram_id, book, unit)
);
