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

/** Ученик ответил боту: напоминания снова приходят (см. MAX_UNANSWERED_REMINDERS в reviews.ts). */
export async function markStudentActive(sql: Sql, studentId: number | string): Promise<void> {
  await sql`
    update students set unanswered_reminders = 0
    where telegram_id = ${studentId} and unanswered_reminders > 0
  `;
}
