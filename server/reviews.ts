import { addDays, REVIEW_COUNT, REVIEW_DAYS, reviewDate } from '../shared/schedule.js';
import type { Dictionary } from '../shared/words/index.js';
import type { Sql } from './db.js';
import { loadDictionary } from './words.js';

// Повторение юнитов: работа с базой. Расписание — в shared/schedule.ts, сообщения бота — в quiz.ts.

export { addDays, REVIEW_COUNT, REVIEW_DAYS, reviewDate, todayInTashkent } from '../shared/schedule.js';

/** Сколько трудных слов в одном повторении. */
export const WORDS_PER_REVIEW = 5;
/** После стольких напоминаний подряд без ответа бот перестаёт напоминать ученику. */
export const MAX_UNANSWERED_REMINDERS = 3;

/**
 * Сколько повторений будет пройдено после сегодняшнего.
 * Даты не сдвигаются: если ученик пропустил несколько дат, одно повторение засчитывается за все.
 */
export function stageAfterReview(completedOn: string, stage: number, today: string): number {
  const reached = REVIEW_DAYS.filter((days) => addDays(completedOn, days) <= today).length;
  return Math.min(REVIEW_COUNT, Math.max(stage + 1, reached));
}

export interface UnitReview {
  book: number;
  unit: number;
  completedOn: string;
  stage: number;
}

export function isDue(review: UnitReview, today: string): boolean {
  const date = reviewDate(review.completedOn, review.stage);
  return date !== null && date <= today;
}

/**
 * Если ученик выучил все слова юнита, юнит встаёт на повторение (с сегодняшнего дня).
 * Возвращает true, если юнит выучен целиком.
 */
export async function markUnitCompleted(
  sql: Sql,
  studentId: number | string,
  book: number,
  unit: number,
  today: string,
): Promise<boolean> {
  const words = (await loadDictionary(sql)).unitWords(book, unit);
  if (words.length === 0) return false;

  const rows = await sql<{ word: string }[]>`
    select word from word_progress where telegram_id = ${studentId} and book = ${book} and unit = ${unit}
  `;
  const learned = new Set(rows.map((row) => row.word));
  if (!words.every((word) => learned.has(word.en))) return false;

  await sql`
    insert into unit_reviews (telegram_id, book, unit, completed_on)
    values (${studentId}, ${book}, ${unit}, ${today})
    on conflict do nothing
  `;
  return true;
}

/**
 * Находит юниты, выученные целиком, но ещё не поставленные на повторение
 * (например, выученные до появления повторений). Датой изучения считается день последнего слова.
 * studentId — проверить только одного ученика, без него — всех.
 */
export async function addMissingCompletedUnits(sql: Sql, studentId: number | string | null = null): Promise<number> {
  const rows = await sql<{ telegram_id: string; book: number; unit: number; words: string[]; last_on: string }[]>`
    select p.telegram_id, p.book, p.unit, array_agg(p.word) as words,
           (max(p.learned_at) at time zone 'Asia/Tashkent')::date::text as last_on
    from word_progress p
    where (${studentId}::bigint is null or p.telegram_id = ${studentId}::bigint)
      and not exists (
        select 1 from unit_reviews r
        where r.telegram_id = p.telegram_id and r.book = p.book and r.unit = p.unit
      )
    group by p.telegram_id, p.book, p.unit
  `;

  const dictionary = await loadDictionary(sql);
  let added = 0;
  for (const row of rows) {
    const words = dictionary.unitWords(row.book, row.unit);
    const learned = new Set(row.words);
    if (words.length === 0 || !words.every((word) => learned.has(word.en))) continue;
    const result = await sql`
      insert into unit_reviews (telegram_id, book, unit, completed_on)
      values (${row.telegram_id}, ${row.book}, ${row.unit}, ${row.last_on})
      on conflict do nothing
    `;
    added += result.count;
  }
  return added;
}

/** Юниты ученика на повторении (не закрытые и не отключённые): сначала те, что повторять раньше. */
export async function openReviews(sql: Sql, studentId: number | string): Promise<UnitReview[]> {
  const rows = await sql<{ book: number; unit: number; completed_on: string; stage: number }[]>`
    select book, unit, completed_on::text as completed_on, stage
    from unit_reviews
    where telegram_id = ${studentId} and closed_at is null and disabled_at is null
  `;
  const dictionary = await loadDictionary(sql);
  return rows
    .map((row) => ({ book: row.book, unit: row.unit, completedOn: row.completed_on, stage: row.stage }))
    .filter((review) => hasWords(dictionary, review))
    .sort(byNextReview);
}

/** Юнит, из которого убрали все слова, повторять не из чего. */
function hasWords(dictionary: Dictionary, review: UnitReview): boolean {
  return dictionary.unitWords(review.book, review.unit).length > 0;
}

/** Сначала юниты, повторение которых наступило раньше. */
function byNextReview(a: UnitReview, b: UnitReview): number {
  const byDate = (reviewDate(a.completedOn, a.stage) ?? '').localeCompare(reviewDate(b.completedOn, b.stage) ?? '');
  return byDate || a.book - b.book || a.unit - b.unit;
}

/** Юниты, которые пора повторить сегодня (включая пропущенные). */
export async function dueReviews(sql: Sql, studentId: number | string, today: string): Promise<UnitReview[]> {
  return (await openReviews(sql, studentId)).filter((review) => isDue(review, today));
}

/**
 * Номера трудных слов юнита (по порядку в словаре): у кого больше ошибок,
 * при равных — случайно. Порядок вопросов перемешан.
 */
export async function pickHardWords(
  sql: Sql,
  studentId: number | string,
  book: number,
  unit: number,
  random: () => number = Math.random,
): Promise<number[]> {
  const words = (await loadDictionary(sql)).unitWords(book, unit);
  const rows = await sql<{ word: string; mistakes: number }[]>`
    select word, mistakes from word_progress where telegram_id = ${studentId} and book = ${book} and unit = ${unit}
  `;
  const mistakes = new Map(rows.map((row) => [row.word, row.mistakes]));
  const picked = words
    .map((word, index) => ({ index, mistakes: mistakes.get(word.en) ?? 0, tie: random() }))
    .sort((a, b) => b.mistakes - a.mistakes || a.tie - b.tie)
    .slice(0, WORDS_PER_REVIEW)
    .map((item) => item.index);
  return shuffle(picked, random);
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Ошибка на повторении: слово становится «труднее» и чаще попадает в следующие повторения. */
export async function addMistake(sql: Sql, studentId: number | string, book: number, unit: number, word: string) {
  await sql`
    update word_progress set mistakes = mistakes + 1
    where telegram_id = ${studentId} and book = ${book} and unit = ${unit} and word = ${word}
  `;
}

export interface ReviewResult {
  /** false — повторение было не по расписанию (дополнительное) и не засчитано. */
  counted: boolean;
  stage: number;
  /** Дата следующего повторения; null — юнит закрыт. */
  nextOn: string | null;
  closed: boolean;
  /** На какую дату было назначено засчитанное сейчас повторение (null — ничего не засчитано сейчас). */
  dueOn: string | null;
}

/** Ученик ответил на все вопросы. Засчитывает повторение, если его пора было пройти. null — юнит не на повторении. */
export async function finishReview(
  sql: Sql,
  studentId: number | string,
  book: number,
  unit: number,
  today: string,
): Promise<ReviewResult | null> {
  const [row] = await sql<{ completed_on: string; stage: number; last_review_on: string | null }[]>`
    select completed_on::text as completed_on, stage, last_review_on::text as last_review_on
    from unit_reviews
    where telegram_id = ${studentId} and book = ${book} and unit = ${unit}
  `;
  if (!row) return null;

  const review: UnitReview = { book, unit, completedOn: row.completed_on, stage: row.stage };
  if (!isDue(review, today)) {
    const nextOn = reviewDate(row.completed_on, row.stage);
    // Повторение уже засчитано сегодня (например, ученик дважды нажал на последний ответ) — это не «лишнее».
    return { counted: row.last_review_on === today, stage: row.stage, nextOn, closed: nextOn === null, dueOn: null };
  }

  const stage = stageAfterReview(row.completed_on, row.stage, today);
  const closed = stage >= REVIEW_COUNT;
  // «and stage = …»: если два нажатия пришли одновременно, повторение засчитается один раз.
  await sql`
    update unit_reviews
    set stage = ${stage}, last_review_on = ${today}, closed_at = case when ${closed}::boolean then now() end
    where telegram_id = ${studentId} and book = ${book} and unit = ${unit} and stage = ${row.stage}
  `;
  return {
    counted: true,
    stage,
    nextOn: reviewDate(row.completed_on, stage),
    closed,
    dueOn: reviewDate(row.completed_on, row.stage),
  };
}

export interface DueStudent {
  studentId: string;
  lang: 'uz' | 'ru' | null;
  /** Сколько напоминаний подряд ученик уже оставил без ответа. */
  unanswered: number;
  reviews: UnitReview[];
}

/**
 * Ученики, которым пора напомнить о повторении. Сразу отмечает, что сегодня им напомнили,
 * поэтому повторный запуск в тот же день никому не пришлёт второе напоминание.
 * Ученики, которые не ответили на 3 напоминания подряд, пропускаются.
 */
export async function claimDueReminders(sql: Sql, today: string): Promise<DueStudent[]> {
  const rows = await sql<
    {
      telegram_id: string;
      lang: 'uz' | 'ru' | null;
      unanswered: number;
      book: number;
      unit: number;
      completed_on: string;
      stage: number;
    }[]
  >`
    update unit_reviews r
    set last_reminded_on = ${today}
    from students s
    where s.telegram_id = r.telegram_id
      and s.unanswered_reminders < ${MAX_UNANSWERED_REMINDERS}
      and r.closed_at is null
      and r.disabled_at is null
      and r.completed_on + (${REVIEW_DAYS}::int[])[r.stage + 1] <= ${today}::date
      and r.last_reminded_on is distinct from ${today}::date
    returning r.telegram_id, s.lang, s.unanswered_reminders as unanswered,
              r.book, r.unit, r.completed_on::text as completed_on, r.stage
  `;

  const dictionary = await loadDictionary(sql);
  const students = new Map<string, DueStudent>();
  for (const row of rows) {
    const review = { book: row.book, unit: row.unit, completedOn: row.completed_on, stage: row.stage };
    if (!hasWords(dictionary, review)) continue;
    let student = students.get(row.telegram_id);
    if (!student) {
      student = { studentId: row.telegram_id, lang: row.lang, unanswered: row.unanswered, reviews: [] };
      students.set(row.telegram_id, student);
    }
    student.reviews.push(review);
  }
  for (const student of students.values()) student.reviews.sort(byNextReview);
  return [...students.values()];
}

/** Бот попытался напомнить ученику: ещё одно напоминание без ответа (пока ученик не ответит). */
export async function countReminder(sql: Sql, studentId: number | string): Promise<void> {
  await sql`update students set unanswered_reminders = unanswered_reminders + 1 where telegram_id = ${studentId}`;
}

/** Повторение юнита, как его видит ученик в приложении. */
export interface StudentReview extends UnitReview {
  closed: boolean;
  /** Ученик отключил повторения этого юнита. */
  disabled: boolean;
}

type StudentReviewRow = {
  book: number;
  unit: number;
  completed_on: string;
  stage: number;
  closed: boolean;
  disabled: boolean;
};

const toStudentReview = (row: StudentReviewRow): StudentReview => ({
  book: row.book,
  unit: row.unit,
  completedOn: row.completed_on,
  stage: row.stage,
  closed: row.closed,
  disabled: row.disabled,
});

/** Все юниты ученика на повторении — для приложения. */
export async function studentReviews(sql: Sql, studentId: number | string): Promise<StudentReview[]> {
  const rows = await sql<StudentReviewRow[]>`
    select book, unit, completed_on::text as completed_on, stage,
           closed_at is not null as closed, disabled_at is not null as disabled
    from unit_reviews
    where telegram_id = ${studentId}
    order by book, unit
  `;
  return rows.map(toStudentReview);
}

/**
 * Ученик отключил или снова включил повторения юнита. Включённые повторения идут по прежним датам:
 * если дата прошла, пока они были отключены, бот напомнит в ближайший вечер.
 * Если сервер ещё не знает, что юнит выучен (последнее слово в пути), юнит встаёт на повторение с сегодняшнего дня.
 */
export async function setReviewsEnabled(
  sql: Sql,
  studentId: number | string,
  book: number,
  unit: number,
  enabled: boolean,
  today: string,
): Promise<StudentReview> {
  const [row] = await sql<StudentReviewRow[]>`
    insert into unit_reviews (telegram_id, book, unit, completed_on, disabled_at)
    values (${studentId}, ${book}, ${unit}, ${today}, case when ${enabled}::boolean then null else now() end)
    on conflict (telegram_id, book, unit) do update set
      disabled_at = case when ${enabled}::boolean then null else coalesce(unit_reviews.disabled_at, now()) end
    returning book, unit, completed_on::text as completed_on, stage,
              closed_at is not null as closed, disabled_at is not null as disabled
  `;
  return toStudentReview(row);
}

/** Язык ученика из базы (null — ещё не выбран). */
export async function studentLang(sql: Sql, studentId: number | string): Promise<'uz' | 'ru' | null> {
  const [row] = await sql<{ lang: 'uz' | 'ru' | null }[]>`select lang from students where telegram_id = ${studentId}`;
  return row?.lang ?? null;
}
