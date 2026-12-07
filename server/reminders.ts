import { InlineKeyboard, type Api } from 'grammy';
import { addDays } from '../shared/schedule.js';
import { appUrl } from './bot.js';
import type { Sql } from './db.js';
import { firstQuestion, QUIZ_TEXTS, type Lang } from './quiz.js';
import {
  addMissingCompletedUnits,
  claimDueReminders,
  countReminder,
  MAX_UNANSWERED_REMINDERS,
  openReviews,
} from './reviews.js';
import { loadStreak } from './rewards.js';
import { ACTIVE_DAY_WORDS } from './streak.js';

export interface RemindersResult {
  today: string;
  /** Сколько выученных юнитов найдено и поставлено на повторение. */
  added: number;
  /** Скольким ученикам пора повторять. */
  students: number;
  sent: number;
  failed: number;
  /** Напоминания о серии: отправлено и не отправлено. */
  streakSent: number;
  streakFailed: number;
}

/** 1 день, 2 дня, 5 дней. */
function ruDays(n: number): string {
  const last2 = n % 100;
  const last = n % 10;
  const word = last2 >= 11 && last2 <= 14 ? 'дней' : last === 1 ? 'день' : last >= 2 && last <= 4 ? 'дня' : 'дней';
  return `${n} ${word}`;
}

export const STREAK_TEXTS = {
  uz: {
    title: (days: number) => `🔥 <b>Seriya: ${days} kun ketma-ket!</b>`,
    words: "Bugun hali o'qimadingiz. Seriya uzilmasligi uchun ilovada 5 ta so'z o'rganing.",
    wordsOrReview:
      "Bugun hali o'qimadingiz. Seriya uzilmasligi uchun ilovada 5 ta so'z o'rganing yoki unitni takrorlang: /review",
    open: '📚 Ochish',
  },
  ru: {
    title: (days: number) => `🔥 <b>Серия: ${ruDays(days)} подряд!</b>`,
    words: 'Сегодня вы ещё не занимались. Выучите 5 слов в приложении, чтобы серия не прервалась.',
    wordsOrReview:
      'Сегодня вы ещё не занимались. Чтобы серия не прервалась, выучите 5 слов в приложении или повторите юнит: /review',
    open: '📚 Открыть',
  },
} satisfies Record<Lang, unknown>;

/**
 * Ежедневно в 21:00.
 * 1. Каждому ученику, у которого наступило повторение, бот присылает первый вопрос по самому срочному юниту.
 *    Остальные юниты бот предложит после этого повторения.
 * 2. Остальным, у кого есть серия 🔥 и кто сегодня ещё не учился, — напоминание о серии.
 * Каждому — не больше одного сообщения в день. Кто не ответил на 3 напоминания подряд,
 * тому бот больше не пишет, пока ученик не вернётся сам.
 * webAppUrl — адрес приложения для кнопки «Открыть» (без него напоминание о серии приходит без кнопки).
 */
export async function sendReminders(
  sql: Sql,
  api: Api,
  today: string,
  webAppUrl: string | null = null,
): Promise<RemindersResult> {
  const added = await addMissingCompletedUnits(sql);
  const students = await claimDueReminders(sql, today);

  let sent = 0;
  let failed = 0;
  for (const student of students) {
    const [review] = student.reviews;
    const lang = student.lang ?? 'uz';
    // Последнее напоминание перед паузой — предупреждаем ученика.
    const notice = student.unanswered + 1 >= MAX_UNANSWERED_REMINDERS ? QUIZ_TEXTS[lang].lastReminder : undefined;
    try {
      const message = await firstQuestion(sql, student.studentId, lang, review.book, review.unit, notice);
      await api.sendMessage(student.studentId, message.text, {
        parse_mode: 'HTML',
        reply_markup: message.reply_markup,
      });
      sent++;
    } catch (error) {
      // Например, ученик заблокировал бота. Это тоже считается напоминанием без ответа.
      failed++;
      console.error(`Напоминание ученику ${student.studentId} не отправлено:`, (error as Error).message ?? error);
    }
    await countReminder(sql, student.studentId);
  }

  const streak = await sendStreakReminders(sql, api, today, webAppUrl);
  return { today, added, students: students.length, sent, failed, streakSent: streak.sent, streakFailed: streak.failed };
}

interface StreakCandidate {
  studentId: string;
  lang: Lang | null;
  unanswered: number;
}

/**
 * Ученики, которым, возможно, пора напомнить о серии: сегодня им ещё не напоминали ни о чём,
 * вчера или позавчера они учились, а сегодня — ещё нет. Сразу отмечает, что сегодня их проверили,
 * поэтому повторный запуск в тот же день второе напоминание не пришлёт.
 */
async function claimStreakCandidates(sql: Sql, today: string): Promise<StreakCandidate[]> {
  return sql<StreakCandidate[]>`
    update students s
    set streak_reminded_on = ${today}
    where s.unanswered_reminders < ${MAX_UNANSWERED_REMINDERS}
      and s.streak_reminded_on is distinct from ${today}::date
      and not exists (
        select 1 from unit_reviews r where r.telegram_id = s.telegram_id and r.last_reminded_on = ${today}::date
      )
      and exists (
        select 1 from daily_activity a
        where a.telegram_id = s.telegram_id
          and a.day between ${addDays(today, -2)}::date and ${addDays(today, -1)}::date
          and (a.words >= ${ACTIVE_DAY_WORDS} or a.units > 0 or a.reviews > 0)
      )
      and not exists (
        select 1 from daily_activity a
        where a.telegram_id = s.telegram_id
          and a.day = ${today}::date
          and (a.words >= ${ACTIVE_DAY_WORDS} or a.units > 0 or a.reviews > 0)
      )
    returning s.telegram_id::text as "studentId", s.lang, s.unanswered_reminders as unanswered
  `;
}

/** Напоминание о серии 🔥 тем, у кого она есть и кто сегодня ещё не учился. */
async function sendStreakReminders(sql: Sql, api: Api, today: string, webAppUrl: string | null) {
  let sent = 0;
  let failed = 0;
  for (const student of await claimStreakCandidates(sql, today)) {
    // Точная серия — с заморозкой: если два дня подряд пропущены, серии уже нет и напоминать не о чем.
    const streak = await loadStreak(sql, student.studentId, today);
    if (streak.days === 0 || streak.today) continue;

    const lang: Lang = student.lang ?? 'uz';
    const t = STREAK_TEXTS[lang];
    const canReview = (await openReviews(sql, student.studentId)).length > 0;
    const lines = [t.title(streak.days), canReview ? t.wordsOrReview : t.words];
    if (student.unanswered + 1 >= MAX_UNANSWERED_REMINDERS) lines.push('', QUIZ_TEXTS[lang].lastReminder);
    try {
      await api.sendMessage(student.studentId, lines.join('\n'), {
        parse_mode: 'HTML',
        reply_markup: webAppUrl ? new InlineKeyboard().webApp(t.open, appUrl(webAppUrl, lang)) : undefined,
      });
      sent++;
    } catch (error) {
      failed++;
      console.error(`Напоминание о серии ученику ${student.studentId} не отправлено:`, (error as Error).message ?? error);
    }
    await countReminder(sql, student.studentId);
  }
  return { sent, failed };
}
