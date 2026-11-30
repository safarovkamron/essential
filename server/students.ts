import type { Sql } from './db.js';
import type { TelegramUser } from './telegram.js';

/** Создаёт ученика при первом входе, при следующих — обновляет имя и время визита. */
export async function upsertStudent(sql: Sql, user: TelegramUser): Promise<void> {
  await sql`
    insert into students (telegram_id, first_name, last_name, username)
    values (${user.id}, ${user.first_name}, ${user.last_name ?? null}, ${user.username ?? null})
    on conflict (telegram_id) do update set
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      username = excluded.username,
      last_seen_at = now()
  `;
}
