import type { Api } from 'grammy';
import type { Sql } from './db.js';
import { firstQuestion } from './quiz.js';
import { addMissingCompletedUnits, claimDueReminders } from './reviews.js';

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
 */
export async function sendReminders(sql: Sql, api: Api, today: string): Promise<RemindersResult> {
  const added = await addMissingCompletedUnits(sql);
  const students = await claimDueReminders(sql, today);

  let sent = 0;
  let failed = 0;
  for (const student of students) {
    const [review] = student.reviews;
    try {
      const message = await firstQuestion(sql, student.studentId, student.lang ?? 'uz', review.book, review.unit);
      await api.sendMessage(student.studentId, message.text, {
        parse_mode: 'HTML',
        reply_markup: message.reply_markup,
      });
      sent++;
    } catch (error) {
      // Например, ученик заблокировал бота. Завтра бот попробует снова.
      failed++;
      console.error(`Напоминание ученику ${student.studentId} не отправлено:`, (error as Error).message ?? error);
    }
  }

  return { today, added, students: students.length, sent, failed };
}
