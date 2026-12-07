-- Сколько напоминаний подряд ученик оставил без ответа. После 3 бот перестаёт напоминать.
-- Обнуляется, когда ученик отвечает на вопрос, пишет боту /start или /review или открывает приложение.
alter table students add column unanswered_reminders smallint not null default 0;
