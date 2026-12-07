import type { Sql } from './db.js';
import type { TelegramUser } from './telegram.js';

/**
 * Создаёт ученика при первом входе, при следующих — обновляет имя и время визита.
 * Ученик открыл приложение — значит, он занимается, и бот снова может ему напоминать.
 */
export async function upsertStudent(sql: Sql, user: TelegramUser): Promise<void> {
  await sql`
    insert into students (telegram_id, first_name, last_name, username)
    values (${user.id}, ${user.first_name}, ${user.last_name ?? null}, ${user.username ?? null})
    on conflict (telegram_id) do update set
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      username = excluded.username,
      last_seen_at = now(),
      unanswered_reminders = 0
  `;
}

/**
 * Язык, выбранный в боте (at — время выбора в секундах, то же, что lang_at в ссылке на приложение).
 * Ученика создаём сразу: бот должен знать его язык (например, для /help) и до первого входа в приложение,
 * а учитель видит в списке, что ученик пришёл. Язык, выбранный в приложении позже, не перезаписываем.
 */
export async function saveBotLang(sql: Sql, user: TelegramUser, lang: 'uz' | 'ru', at: number): Promise<void> {
  await upsertStudent(sql, user);
  await sql`
    update students set lang = ${lang}, lang_updated_at = to_timestamp(${at})
    where telegram_id = ${user.id}
      and (lang is null or lang_updated_at is null or lang_updated_at <= to_timestamp(${at}))
  `;
}

/** Ученик ответил боту: напоминания снова приходят (см. MAX_UNANSWERED_REMINDERS в reviews.ts). */
export async function markStudentActive(sql: Sql, studentId: number | string): Promise<void> {
  await sql`
    update students set unanswered_reminders = 0
    where telegram_id = ${studentId} and unanswered_reminders > 0
  `;
}
