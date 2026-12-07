import { InlineKeyboard } from 'grammy';
import type { Dictionary, Word } from '../shared/words/index.js';
import type { Sql } from './db.js';
import { unitName, type Lang } from './quiz.js';
import { MIN_UNIT_WORDS, USUAL_UNIT_WORDS, type ParsedFile, type RowError } from './wordFile.js';
import { forgetDictionary } from './words.js';

// Загрузка слов учителем: проверка файла, итог с кнопками «Сохранить / Отмена», сохранение в базу.
// Присланный файл ждёт подтверждения в таблице word_uploads.
// JSON передаётся в базу как текст (::text::jsonb): иначе драйвер закодирует строку ещё раз.

export type UnitStatus = 'new' | 'changed' | 'same' | 'errors' | 'tooFew';

export interface PlannedUnit {
  book: number;
  unit: number;
  words: Word[];
  status: UnitStatus;
}

export interface UploadPlan {
  units: PlannedUnit[];
  errors: RowError[];
}

/** Юниты, которые будут сохранены: новые и изменённые. */
export function unitsToSave(plan: UploadPlan): PlannedUnit[] {
  return plan.units.filter((u) => u.status === 'new' || u.status === 'changed');
}

const sameWords = (a: Word[], b: Word[]) => JSON.stringify(a) === JSON.stringify(b);

/** Сравнивает файл с тем, что уже есть в базе. */
export function planUpload(file: ParsedFile, dictionary: Dictionary): UploadPlan {
  const units = file.units.map((u): PlannedUnit => {
    const current = dictionary.unitWords(u.book, u.unit);
    let status: UnitStatus;
    if (u.hasErrors) status = 'errors';
    else if (u.words.length < MIN_UNIT_WORDS) status = 'tooFew';
    else if (current.length === 0) status = 'new';
    else status = sameWords(current, u.words) ? 'same' : 'changed';
    return { book: u.book, unit: u.unit, words: u.words, status };
  });
  return { units, errors: file.errors };
}

export const UPLOAD_TEXTS = {
  uz: {
    notTeacher: "So'zlarni faqat o'qituvchi yuklay oladi.",
    templateCaption:
      "📄 Yangi so'zlar uchun shablon.\n\n" +
      "Bir qator — bitta so'z. Ustunlar: kitob (1–6), unit (1–30), English, O'zbekcha, Русский. " +
      "Bir nechta tarjima — vergul bilan. Ikkinchi qator — namuna, uni o'chirmasa ham bo'ladi.\n\n" +
      "To'ldirib, faylni shu chatga yuboring. Faqat yangi unitlarni yuborsa bo'ladi — qolganlari o'zgarmaydi.\n\n" +
      "Tayyor unitdagi so'zlarni tuzatish uchun — «📚 Barcha so'zlar» tugmasi.",
    allWords: "📚 Barcha so'zlar",
    allCaption:
      "📚 Ilovadagi barcha so'zlar.\n\n" +
      "Kerakli qatorlarni tuzating va faylni shu chatga qaytarib yuboring. " +
      "Fayldagi unitlar to'liq almashtiriladi, qolganlari o'zgarmaydi. " +
      "So'zni olib tashlash uchun uning qatorini o'chiring.",
    needXlsx: "Excel fayli (.xlsx) kerak. Shablon — /words buyrug'i.",
    tooBig: 'Fayl juda katta.',
    unreadable: "Faylni o'qib bo'lmadi. Uni Excelda .xlsx qilib saqlang va qayta yuboring.",
    empty: "Faylda birorta ham so'z topilmadi. Shablon — /words buyrug'i.",
    title: '📥 Fayl tekshirildi',
    new: (name: string, count: number) => `🆕 ${name} — ${count} ta so'z, yangi`,
    changed: (name: string, count: number) => `✏️ ${name} — ${count} ta so'z, o'zgargan`,
    errors: (name: string) => `❌ ${name} — xatolar bor, saqlanmaydi`,
    tooFew: (name: string) => `❌ ${name} — ${MIN_UNIT_WORDS} tadan kam so'z, saqlanmaydi`,
    unusual: ` ⚠️ odatda ${USUAL_UNIT_WORDS} ta`,
    same: (count: number) => `O'zgarmagan unitlar: ${count}`,
    more: (count: number) => `…yana ${count} ta`,
    errorsTitle: 'Xatolar:',
    row: (row: number) => `${row}-qator`,
    problems: {
      book: "kitob 1 dan 6 gacha son bo'lishi kerak",
      unit: "unit 1 dan 30 gacha son bo'lishi kerak",
      english: "inglizcha so'z yo'q",
      englishLong: "inglizcha so'z 80 harfdan uzun",
      uz: "o'zbekcha tarjima yo'q",
      ru: "ruscha tarjima yo'q",
      duplicate: (row: number) => `bu so'z unitda allaqachon bor (${row}-qator)`,
    },
    ask: 'Saqlaymizmi?',
    nothingToSave: "Saqlanadigan narsa yo'q.",
    save: '✅ Saqlash',
    cancel: 'Bekor qilish',
    saved: "✅ Saqlandi. O'quvchilar ilovani qayta ochganda yangi so'zlarni ko'radi.",
    cancelled: 'Bekor qilindi, hech narsa saqlanmadi.',
    expired: "Bu fayl allaqachon ko'rib chiqilgan. Kerak bo'lsa, uni qayta yuboring.",
  },
  ru: {
    notTeacher: 'Загружать слова может только учитель.',
    templateCaption:
      '📄 Шаблон для новых слов.\n\n' +
      "Одна строка — одно слово. Столбцы: книга (1–6), юнит (1–30), English, O'zbekcha, Русский. " +
      'Несколько вариантов перевода — через запятую. Вторая строка — пример, её можно не удалять.\n\n' +
      'Заполните и отправьте файл в этот чат. Можно присылать только новые юниты — остальные не изменятся.\n\n' +
      'Чтобы исправить слова в готовом юните — кнопка «📚 Все слова».',
    allWords: '📚 Все слова',
    allCaption:
      '📚 Все слова, которые сейчас есть в приложении.\n\n' +
      'Исправьте нужные строки и отправьте файл обратно в этот чат. ' +
      'Юниты из файла заменятся целиком, остальные не изменятся. ' +
      'Чтобы убрать слово, удалите его строку.',
    needXlsx: 'Нужен файл Excel (.xlsx). Шаблон — команда /words.',
    tooBig: 'Файл слишком большой.',
    unreadable: 'Не удалось прочитать файл. Сохраните его в Excel как .xlsx и отправьте снова.',
    empty: 'В файле не нашлось ни одного слова. Шаблон — команда /words.',
    title: '📥 Проверил файл',
    new: (name: string, count: number) => `🆕 ${name} — слов: ${count}, новый`,
    changed: (name: string, count: number) => `✏️ ${name} — слов: ${count}, изменён`,
    errors: (name: string) => `❌ ${name} — есть ошибки, не сохранится`,
    tooFew: (name: string) => `❌ ${name} — меньше ${MIN_UNIT_WORDS} слов, не сохранится`,
    unusual: ` ⚠️ обычно ${USUAL_UNIT_WORDS}`,
    same: (count: number) => `Юнитов без изменений: ${count}`,
    more: (count: number) => `…и ещё ${count}`,
    errorsTitle: 'Ошибки:',
    row: (row: number) => `строка ${row}`,
    problems: {
      book: 'книга должна быть числом от 1 до 6',
      unit: 'юнит должен быть числом от 1 до 30',
      english: 'нет английского слова',
      englishLong: 'английское слово длиннее 80 букв',
      uz: 'нет перевода на узбекский',
      ru: 'нет перевода на русский',
      duplicate: (row: number) => `это слово уже есть в юните (строка ${row})`,
    },
    ask: 'Сохранить?',
    nothingToSave: 'Сохранять нечего.',
    save: '✅ Сохранить',
    cancel: 'Отмена',
    saved: '✅ Сохранено. Ученики увидят новые слова, когда снова откроют приложение.',
    cancelled: 'Отменено, ничего не сохранено.',
    expired: 'Этот файл уже обработан. Если нужно, отправьте его снова.',
  },
} satisfies Record<Lang, unknown>;

const MAX_UNIT_LINES = 40;
const MAX_ERROR_LINES = 15;

function errorText(error: RowError, lang: Lang): string {
  const t = UPLOAD_TEXTS[lang];
  const problem =
    error.problem === 'duplicate' ? t.problems.duplicate(error.firstRow ?? 0) : t.problems[error.problem];
  return `${t.row(error.row)}: ${problem}`;
}

/** Итог проверки файла (без последней строки-вопроса). Обычный текст, без HTML. */
export function planText(plan: UploadPlan, lang: Lang): string {
  const t = UPLOAD_TEXTS[lang];
  const lines = [t.title, ''];

  const shown = plan.units.filter((u) => u.status !== 'same');
  for (const u of shown.slice(0, MAX_UNIT_LINES)) {
    const name = unitName(u.book, u.unit);
    const count = u.words.length;
    if (u.status === 'new' || u.status === 'changed') {
      lines.push(t[u.status](name, count) + (count === USUAL_UNIT_WORDS ? '' : t.unusual));
    } else if (u.status === 'errors' || u.status === 'tooFew') {
      lines.push(t[u.status](name));
    }
  }
  if (shown.length > MAX_UNIT_LINES) lines.push(t.more(shown.length - MAX_UNIT_LINES));

  const same = plan.units.length - shown.length;
  if (same > 0) lines.push(t.same(same));

  if (plan.errors.length > 0) {
    lines.push('', t.errorsTitle);
    for (const error of plan.errors.slice(0, MAX_ERROR_LINES)) lines.push(errorText(error, lang));
    if (plan.errors.length > MAX_ERROR_LINES) lines.push(t.more(plan.errors.length - MAX_ERROR_LINES));
  }
  return lines.join('\n');
}

export function saveKeyboard(uploadId: number, lang: Lang): InlineKeyboard {
  const t = UPLOAD_TEXTS[lang];
  return new InlineKeyboard().text(t.save, `w:save:${lang}:${uploadId}`).text(t.cancel, `w:cancel:${lang}:${uploadId}`);
}

/** Кнопка «📚 Все слова» под шаблоном. */
export function allWordsKeyboard(lang: Lang): InlineKeyboard {
  return new InlineKeyboard().text(UPLOAD_TEXTS[lang].allWords, `w:all:${lang}`);
}

export function parseAllWordsData(data: string): Lang | null {
  const match = /^w:all:(uz|ru)$/.exec(data);
  return match ? (match[1] as Lang) : null;
}

export function parseUploadData(data: string): { action: 'save' | 'cancel'; lang: Lang; id: number } | null {
  const match = /^w:(save|cancel):(uz|ru):(\d{1,9})$/.exec(data);
  return match ? { action: match[1] as 'save' | 'cancel', lang: match[2] as Lang, id: Number(match[3]) } : null;
}

/** Запоминает юниты, которые учитель сохранит кнопкой. Старые неподтверждённые файлы удаляются. */
export async function storeUpload(sql: Sql, teacherId: number, units: PlannedUnit[]): Promise<number> {
  await sql`delete from word_uploads where created_at < now() - interval '7 days'`;
  const data = units.map(({ book, unit, words }) => ({ book, unit, words }));
  const [row] = await sql<{ id: number }[]>`
    insert into word_uploads (teacher_id, units) values (${teacherId}, ${JSON.stringify(data)}::text::jsonb)
    returning id
  `;
  return row.id;
}

/**
 * Сохраняет присланные слова: юниты из файла заменяются целиком. Прогресс учеников по словам,
 * которых больше нет в юните, удаляется; по остальным — сохраняется.
 * Возвращает сколько юнитов сохранено, или null, если файл уже сохранён или отменён.
 */
export async function applyUpload(sql: Sql, teacherId: number, uploadId: number): Promise<number | null> {
  const saved = await sql.begin(async (tx) => {
    const [upload] = await tx<{ units: { book: number; unit: number; words: Word[] }[] }[]>`
      delete from word_uploads where id = ${uploadId} and teacher_id = ${teacherId} returning units
    `;
    if (!upload) return null;
    for (const { book, unit, words } of upload.units) {
      await tx`delete from words where book = ${book} and unit = ${unit}`;
      await tx`
        insert into words (book, unit, position, en, uz, ru)
        select ${book}, ${unit}, (w.ord - 1)::smallint, w.value->>'en',
               array(select jsonb_array_elements_text(w.value->'uz')),
               array(select jsonb_array_elements_text(w.value->'ru'))
        from jsonb_array_elements(${JSON.stringify(words)}::text::jsonb) with ordinality as w(value, ord)
      `;
      const english = words.map((w) => w.en);
      await tx`
        delete from word_progress
        where book = ${book} and unit = ${unit} and not (word = any(${english}::text[]))
      `;
    }
    return upload.units.length;
  });
  forgetDictionary();
  return saved;
}

/** Учитель нажал «Отмена». false — файл уже сохранён или отменён. */
export async function cancelUpload(sql: Sql, teacherId: number, uploadId: number): Promise<boolean> {
  const result = await sql`delete from word_uploads where id = ${uploadId} and teacher_id = ${teacherId}`;
  return result.count > 0;
}
