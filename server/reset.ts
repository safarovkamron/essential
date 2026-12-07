import { BADGES, badgeCoins } from '../shared/badges.js';
import { xpForLevel } from '../shared/stats.js';
import { badgeKey } from './badges.js';
import type { Sql } from './db.js';
import type { Id } from './ledger.js';

// Сброс перед запуском: все ученики начинают с нуля. Учитель, который сбросил, получает 100 уровень и все значки.
// Запускается командой /reset в боте (только учитель, с подтверждением). Перед удалением — копия в схеме backup_<время>.

/** Таблицы с прогрессом учеников. Все ссылаются на students (on delete cascade). Слова книг (words) не трогаем. */
const PROGRESS_TABLES = ['word_progress', 'unit_reviews', 'rewards', 'daily_activity', 'first_learning'] as const;

const GIFT_LEVEL = 100;

export interface ResetCounts {
  students: number;
  words: number;
  units: number;
  badges: number;
}

/** Что удалится: для вопроса «Точно удалить?». */
export async function resetPreview(sql: Sql): Promise<ResetCounts> {
  const [row] = await sql<ResetCounts[]>`
    select
      (select count(*) from students)::int as students,
      (select count(*) from word_progress)::int as words,
      (select count(*) from unit_reviews)::int as units,
      (select count(*) from rewards where starts_with(key, 'badge:'))::int as badges
  `;
  return row;
}

/** Награды в подарок: 100 уровень, все значки со всеми ступенями. Повторяющиеся — столько раз, чтобы превратились. */
export function giftRewards(): { key: string; xp: number; coins: number }[] {
  const rows = [{ key: `gift:level${GIFT_LEVEL}`, xp: xpForLevel(GIFT_LEVEL), coins: 0 }];
  const repeat = (key: (n: number) => string, times: number) => {
    for (let n = 1; n <= times; n++) rows.push({ key: key(n), xp: 0, coins: 0 });
  };
  for (const def of BADGES) {
    if (def.repeatable) {
      // Как в checkBadges: монет за повторяющиеся нет, секретный значок — отдельная строка ниже.
      for (const tier of def.tiers ?? [null]) {
        const times = def.evolves && (def.evolves.tier ?? null) === tier ? def.evolves.after : 1;
        repeat((n) => badgeKey(def.id, tier, `gift${n}`), times);
      }
    } else {
      for (const tier of def.tiers ?? [null]) {
        rows.push({ key: badgeKey(def.id, tier), xp: 0, coins: badgeCoins(def, tier) });
      }
    }
  }
  return rows;
}

/** '2026-12-08' → '2026-12-07'. */
function dayBefore(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

export interface ResetResult extends ResetCounts {
  /** Схема с копией данных до сброса. */
  backup: string;
  /** Подарок выдан (учитель есть в базе: он хотя бы раз открывал приложение или выбирал язык в боте). */
  gifted: boolean;
}

type Lang = 'uz' | 'ru';

export const RESET_TEXTS = {
  uz: {
    confirm: (c: ResetCounts) =>
      [
        "⚠️ <b>Qayta boshlash: barcha o'quvchilar noldan boshlaydi</b>",
        '',
        "O'chiriladi:",
        `👥 ro'yxatdagi o'quvchilar: ${c.students}`,
        `📚 o'rganilgan so'zlar: ${c.words}`,
        `🔔 o'rganilgan unitlar: ${c.units}`,
        `🏅 nishonlar: ${c.badges}`,
        '',
        "Kitoblardagi so'zlar qoladi. O'chirishdan oldin bazada nusxa saqlanadi.",
        `Shundan keyin akkauntingiz ${GIFT_LEVEL}-daraja va barcha nishonlarni oladi.`,
        '',
        "O'chirilsinmi?",
      ].join('\n'),
    yes: "🗑 Ha, hammasini o'chirish",
    no: 'Bekor qilish',
    cancelled: "Bekor qilindi. Hech narsa o'chirilmadi.",
    working: '⏳ Bajarilmoqda…',
    done: (r: ResetResult) =>
      [
        "✅ <b>Tayyor: barcha o'quvchilar noldan boshlaydi.</b>",
        '',
        `O'chirildi: ${r.words} ta so'z, ${r.units} ta unit, ${r.badges} ta nishon.`,
        `Ro'yxatda faqat siz qoldingiz (oldin ${r.students} kishi edi).`,
        `Nusxa: <code>${r.backup}</code>`,
        '',
        r.gifted
          ? `🎁 Akkauntingiz: ${GIFT_LEVEL}-daraja va barcha ${BADGES.length} ta nishon. Ko'rish uchun ilovani oching.`
          : "🎁 Sovg'a berilmadi: avval ilovani oching, keyin /reset ni qayta yuboring.",
      ].join('\n'),
    failed: "❌ Bo'lmadi. Hech narsa o'chirilmadi — yana urinib ko'ring.",
  },
  ru: {
    confirm: (c: ResetCounts) =>
      [
        '⚠️ <b>Сброс: все ученики начнут с нуля</b>',
        '',
        'Будет удалено:',
        `👥 учеников в списке: ${c.students}`,
        `📚 выученных слов: ${c.words}`,
        `🔔 выученных юнитов: ${c.units}`,
        `🏅 значков: ${c.badges}`,
        '',
        'Слова книг останутся. Перед удалением сохраню копию в базе.',
        `После сброса ваш аккаунт получит ${GIFT_LEVEL} уровень и все значки.`,
        '',
        'Удалить?',
      ].join('\n'),
    yes: '🗑 Да, удалить всё',
    no: 'Отмена',
    cancelled: 'Сброс отменён. Ничего не удалено.',
    working: '⏳ Сбрасываю…',
    done: (r: ResetResult) =>
      [
        '✅ <b>Готово: все ученики начинают с нуля.</b>',
        '',
        `Удалено: слов — ${r.words}, юнитов — ${r.units}, значков — ${r.badges}.`,
        `В списке учеников остались только вы (было ${r.students}).`,
        `Копия: <code>${r.backup}</code>`,
        '',
        r.gifted
          ? `🎁 Ваш аккаунт: ${GIFT_LEVEL} уровень и все значки (${BADGES.length}). Откройте приложение, чтобы посмотреть.`
          : '🎁 Подарок не выдан: сначала откройте приложение, потом снова /reset.',
      ].join('\n'),
    failed: '❌ Не получилось. Ничего не удалено — попробуйте ещё раз.',
  },
} satisfies Record<Lang, unknown>;

/**
 * Удаляет прогресс всех учеников (и самих учеников из списка), кроме строки учителя, — у него обнуляет прогресс.
 * Потом дарит учителю 100 уровень и все значки. Всё в одной транзакции: или целиком, или ничего.
 */
export async function resetAll(sql: Sql, teacherId: Id, today: string, now = new Date()): Promise<ResetResult> {
  const counts = await resetPreview(sql);
  // backup_20261208_163005 — время по UTC. Имя собираем сами из цифр, поэтому его можно вставить в SQL.
  const backup = `backup_${now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '_')}`;
  let gifted = false;

  await sql.begin(async (tx) => {
    // Две нажатые подряд кнопки не должны сбрасывать одновременно. Если копия с этим временем уже есть,
    // её не трогаем: в ней данные до первого сброса.
    await tx`select pg_advisory_xact_lock(hashtext('reset-all'))`;
    await tx.unsafe(`create schema if not exists ${backup}`);
    for (const table of ['students', ...PROGRESS_TABLES]) {
      await tx.unsafe(`create table if not exists ${backup}.${table} as table public.${table}`);
    }

    await tx`delete from students where telegram_id <> ${teacherId}`;
    for (const table of PROGRESS_TABLES) {
      await tx.unsafe(`delete from ${table} where telegram_id = $1`, [String(teacherId)]);
    }
    await tx`
      update students set
        worn_badge = null, typing_streak = 0, perfect_reviews = 0,
        unanswered_reminders = 0, streak_reminded_on = null
      where telegram_id = ${teacherId}
    `;

    // Подарок записан вчерашним днём: иначе 109 000 ⭐ попали бы в «сегодня» и сразу выполнили цель дня.
    const [student] = await tx`select 1 from students where telegram_id = ${teacherId}`;
    gifted = Boolean(student);
    if (student) {
      const day = dayBefore(today);
      const rows = giftRewards().map((gift) => ({ telegram_id: String(teacherId), day, created_at: now, ...gift }));
      await tx`insert into rewards ${tx(rows, 'telegram_id', 'key', 'day', 'xp', 'coins', 'created_at')}`;
    }
  });

  return { ...counts, backup, gifted };
}
