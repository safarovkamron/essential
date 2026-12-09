-- Новости от учителя всем ученикам (команда /news). Одна строка — какая новость какому ученику уже ушла,
-- чтобы при повторном нажатии или повторе от Telegram никто не получил её дважды.
-- delivered = false — Telegram не доставил (например, ученик заблокировал бота).
create table news_sent (
  telegram_id bigint not null references students (telegram_id) on delete cascade,
  news        text not null,
  delivered   boolean not null default false,
  sent_at     timestamptz not null default now(),
  primary key (telegram_id, news)
);
