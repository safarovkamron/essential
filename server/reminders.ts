import type { Api } from 'grammy';
import type { Sql } from './db.js';
import { firstQuestion, QUIZ_TEXTS } from './quiz.js';
import { addMissingCompletedUnits, claimDueReminders, countReminder, MAX_UNANSWERED_REMINDERS } from './reviews.js';

export interface RemindersResult {
  today: string;
  /** Сколько выученных юнитов найдено и поставлено на повторение. */
  added: number;
  /** Скольким ученикам пора повторять. */
  students: number;
  sent: number;
  failed: number;
}

/**
 * Ежедневное напоминание: каждому ученику, у которого наступило повторение, бот присылает
 * первый вопрос по самому срочному юниту. Остальные юниты бот предложит после этого повторения.
 * Кто не ответил на 3 напоминания подряд, тому бот больше не пишет, пока ученик не вернётся сам.
 */
export async function sendReminders(sql: Sql, api: Api, today: string): Promise<RemindersResult> {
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

  return { today, added, students: students.length, sent, failed };
}
