/**
 * Учителя — это номера Telegram из настройки TEACHER_IDS на Vercel (через запятую).
 * Свой номер учитель узнаёт командой /id в боте.
 */
export function isTeacher(telegramId: number): boolean {
  const ids = (process.env.TEACHER_IDS ?? '').split(/[\s,;]+/).filter(Boolean);
  return ids.includes(String(telegramId));
}
