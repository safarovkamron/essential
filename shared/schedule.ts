// Расписание повторения юнитов. Общее для приложения и сервера, поэтому даты везде одинаковые.

/** Через сколько дней после изучения юнита приходят повторения. */
export const REVIEW_DAYS = [1, 3, 7, 14, 30];
export const REVIEW_COUNT = REVIEW_DAYS.length;

const TIME_ZONE = 'Asia/Tashkent';

/** Сегодняшняя дата в Ташкенте: '2026-12-07'. */
export function todayInTashkent(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Который час в Ташкенте: 0–23. */
export function hourInTashkent(now = new Date()): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now);
  return Number(hour);
}

/** День недели даты '2026-12-13': 0 — воскресенье, 6 — суббота. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Даты всех повторений юнита, выученного в день completedOn. */
export function reviewDates(completedOn: string): string[] {
  return REVIEW_DAYS.map((days) => addDays(completedOn, days));
}

/** Дата повторения, которое идёт после `stage` пройденных. null — все пройдены. */
export function reviewDate(completedOn: string, stage: number): string | null {
  return stage < REVIEW_COUNT ? addDays(completedOn, REVIEW_DAYS[stage]) : null;
}
