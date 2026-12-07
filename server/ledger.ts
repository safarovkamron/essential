import type postgres from 'postgres';

// Таблица rewards: одна строка — одна награда (опыт, монеты, значок). Общие запросы для rewards.ts и badges.ts.

/** Запросы и в транзакции, и без неё. */
export type Query = postgres.ISql<{}>;
export type Tx = postgres.TransactionSql<{}>;
export type Id = number | string;

export async function totalXp(q: Query, studentId: Id): Promise<number> {
  const [row] = await q<{ xp: number }[]>`
    select coalesce(sum(xp), 0)::int as xp from rewards where telegram_id = ${studentId}
  `;
  return row.xp;
}

/** Выдаёт награду, если такой ещё не было. true — выдана сейчас. */
export async function give(
  tx: Tx,
  studentId: Id,
  key: string,
  day: string,
  now: Date,
  xp: number,
  coins: number,
): Promise<boolean> {
  const result = await tx`
    insert into rewards (telegram_id, key, day, xp, coins, created_at)
    values (${studentId}, ${key}, ${day}, ${xp}, ${coins}, ${now})
    on conflict do nothing
  `;
  return result.count > 0;
}

export async function hasReward(q: Query, studentId: Id, key: string): Promise<boolean> {
  const rows = await q`select 1 from rewards where telegram_id = ${studentId} and key = ${key}`;
  return rows.length > 0;
}

/** Сколько наград, ключ которых начинается с prefix (например, 'unit:1:'). */
export async function countRewards(q: Query, studentId: Id, prefix: string, day?: string): Promise<number> {
  const [row] = await q<{ count: number }[]>`
    select count(*)::int as count from rewards
    where telegram_id = ${studentId} and starts_with(key, ${prefix})
      and (${day ?? null}::date is null or day = ${day ?? null}::date)
  `;
  return row.count;
}
