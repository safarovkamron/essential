import type { BadgeGroup } from '../../shared/badges.js';

export type Lang = 'uz' | 'ru';

export const LANGS: Lang[] = ['uz', 'ru'];

export function isLang(value: unknown): value is Lang {
  return value === 'uz' || value === 'ru';
}

/** 1 день, 2 дня, 5 дней. */
function ruPlural(n: number, one: string, few: string, many: string): string {
  const last2 = n % 100;
  const last = n % 10;
  if (last2 >= 11 && last2 <= 14) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

const ruDays = (n: number) => `${n} ${ruPlural(n, 'день', 'дня', 'дней')}`;

const uz = {
  chooseBook: 'Kitobni tanlang',
  chooseUnit: 'Unitni tanlang',
  soon: 'Tez orada',
  learned: "O'rganildi",
  back: 'Orqaga',
  close: 'Yopish',
  listen: 'Tinglash',
  newWord: "Yangi so'z",
  next: 'Keyingi',
  startPractice: 'Mashqni boshlash',
  chooseTranslation: 'Tarjimasini tanlang',
  chooseEnglish: 'Inglizchasini tanlang',
  continue: 'Davom etish',
  wellDone: 'Barakalla!',
  unitDone: (unit: number) => `Unit ${unit} so'zlari o'rganildi`,
  reviewsTitle: '🔔 Unitni takrorlash',
  reviewsHint:
    "So'zlar esdan chiqmasligi uchun bot kechqurun shu unitning 5 ta qiyin so'zini yuboradi — 1, 3, 7, 14 va 30 kundan keyin:",
  disableReviews: "Takrorlashni o'chirish",
  reviewsOff: "🔕 Takrorlash o'chirilgan",
  reviewsOffHint: 'Bot bu unit haqida eslatmaydi.',
  enableReviews: 'Takrorlashni yoqish',
  unitClosed: '🏆 Barcha takrorlashlar bajarildi. Unit yopildi!',
  backToUnits: 'Unitlarga qaytish',
  learnAgain: "Qaytadan o'rganish",
  students: "O'quvchilar",
  studentsHint: "O'quvchilarning natijalari",
  studentsCount: (count: number) => `Jami: ${count} ta o'quvchi`,
  noStudents: "Hali o'quvchilar yo'q",
  wordsLearned: "O'rganilgan so'zlar",
  mistakes: 'Xatolar',
  lastSeen: 'Oxirgi kirish',
  today: 'bugun',
  months: ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'],
  loadError: "Yuklab bo'lmadi",
  retry: 'Qayta urinish',
  // Profil: daraja, seriya, kunlik maqsad
  profile: 'Profil',
  level: (n: number) => `${n}-daraja`,
  toNextLevel: (left: number, next: number) => `${next}-darajagacha yana ${left} ⭐`,
  streakDays: (n: number) => `${n} kun ketma-ket`,
  streakToday: 'Bugungi kun hisoblandi ✅',
  streakHowTo: "Bugun hisoblanishi uchun 5 ta so'z o'rganing yoki botda takrorlang.",
  freezeReady: "❄️ Muzlatish tayyor: bir kun o'tkazib yuborsangiz, seriya uzilmaydi.",
  freezeUsed: (days: number) => `❄️ Muzlatish ishlatildi. ${days} kundan keyin yana tayyor bo'ladi.`,
  goalTitle: 'Kunlik maqsad',
  goalDone: 'Bugungi maqsad bajarildi ✅',
  goalLeft: (left: number) => `Yana ${left} ⭐ qoldi`,
  goalNames: { 25: '🙂 Oson', 50: "💪 O'rtacha", 100: '🔥 Kuchli' } as Record<number, string>,
  goalHints: { 25: "≈ 5 ta yangi so'z", 50: "≈ 10 ta yangi so'z", 100: '≈ butun unit' } as Record<number, string>,
  goalBonusNote: "Maqsad bajarilsa — bonus ⭐. Maqsad qancha katta bo'lsa, bonus shuncha ko'p.",
  celebrateGoal: 'Kunlik maqsad bajarildi!',
  celebrateBonus: (xp: number) => `Bonus: +${xp} ⭐`,
  celebrateLevel: (n: number) => `Yangi daraja: ${n}!`,
  celebrateLevelSub: 'Shunday davom eting!',
  great: "Zo'r!",
  // Nishonlar
  badgesTitle: 'Nishonlar',
  badgeGroups: {
    study: "O'qish",
    reviews: 'Takrorlash',
    streak: 'Seriya va maqsad',
    fun: 'Qiziqarli',
    secret: 'Maxfiy',
  } as Record<BadgeGroup, string>,
  secretBadge: 'Maxfiy nishon',
  secretHint: "Uni qanday olish — sir 🤫 Nishonlarni yig'ishda davom eting!",
  badgeHow: 'Qanday olinadi',
  badgeTimes: (n: number) => `${n} marta olingan`,
  badgeGot: 'Olingan',
  badgeFirst: 'Birinchi marta',
  badgeLast: 'Oxirgi marta',
  badgeNotYet: 'Hali olinmagan',
  badgeKeepGoing: "Yig'ishda davom eting — maxfiy nishonni olasiz!",
  badgeEvolved: (to: string) => `Maxfiy nishonga aylandi: ${to}`,
  badgeFrom: (from: string) => `${from} nishonidan paydo bo'ldi`,
  wear: 'Taqish',
  takeOff: 'Yechish',
  worn: 'Taqilgan',
  wearHint: "Taqilgan nishon profilingizda va o'qituvchiga ko'rinadi.",
  celebrateBadge: 'Yangi nishon!',
  celebrateBadges: 'Yangi nishonlar!',
  celebrateSecret: 'Maxfiy nishon!',
  celebrateEvolve: (from: string) => `${from} yangi nishonga aylandi`,
};

export type Strings = typeof uz;

const ru: Strings = {
  chooseBook: 'Выберите книгу',
  chooseUnit: 'Выберите юнит',
  soon: 'Скоро',
  learned: 'Выучено',
  back: 'Назад',
  close: 'Закрыть',
  listen: 'Послушать',
  newWord: 'Новое слово',
  next: 'Далее',
  startPractice: 'Начать упражнения',
  chooseTranslation: 'Выберите перевод',
  chooseEnglish: 'Выберите английское слово',
  continue: 'Продолжить',
  wellDone: 'Отлично!',
  unitDone: (unit: number) => `Все слова Unit ${unit} выучены`,
  reviewsTitle: '🔔 Повторение юнита',
  reviewsHint:
    'Чтобы слова не забылись, бот пришлёт вечером 5 трудных слов из этого юнита — через 1, 3, 7, 14 и 30 дней:',
  disableReviews: 'Отключить повторения',
  reviewsOff: '🔕 Повторения отключены',
  reviewsOffHint: 'Бот не будет напоминать об этом юните.',
  enableReviews: 'Включить повторения',
  unitClosed: '🏆 Все повторения пройдены. Юнит закрыт!',
  backToUnits: 'К юнитам',
  learnAgain: 'Учить заново',
  students: 'Ученики',
  studentsHint: 'Прогресс учеников',
  studentsCount: (count: number) => `Всего учеников: ${count}`,
  noStudents: 'Пока нет учеников',
  wordsLearned: 'Выучено слов',
  mistakes: 'Ошибок',
  lastSeen: 'Последний вход',
  today: 'сегодня',
  months: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  loadError: 'Не удалось загрузить',
  retry: 'Повторить',
  // Профиль: уровень, серия, цель дня
  profile: 'Профиль',
  level: (n: number) => `Уровень ${n}`,
  toNextLevel: (left: number, next: number) => `Ещё ${left} ⭐ до уровня ${next}`,
  streakDays: (n: number) => `${ruDays(n)} подряд`,
  streakToday: 'Сегодня уже засчитано ✅',
  streakHowTo: 'Чтобы засчитать сегодня, выучите 5 слов или пройдите повторение в боте.',
  freezeReady: '❄️ Заморозка готова: если пропустить один день, серия не прервётся.',
  freezeUsed: (days: number) => `❄️ Заморозка использована. Снова будет готова через ${ruDays(days)}.`,
  goalTitle: 'Цель дня',
  goalDone: 'Цель на сегодня выполнена ✅',
  goalLeft: (left: number) => `Осталось ${left} ⭐`,
  goalNames: { 25: '🙂 Лёгкая', 50: '💪 Обычная', 100: '🔥 Сильная' },
  goalHints: { 25: '≈ 5 новых слов', 50: '≈ 10 новых слов', 100: '≈ целый юнит' },
  goalBonusNote: 'За выполненную цель — бонус ⭐. Чем больше цель, тем больше бонус.',
  celebrateGoal: 'Цель дня выполнена!',
  celebrateBonus: (xp: number) => `Бонус: +${xp} ⭐`,
  celebrateLevel: (n: number) => `Новый уровень: ${n}!`,
  celebrateLevelSub: 'Так держать!',
  great: 'Ура!',
  // Значки
  badgesTitle: 'Значки',
  badgeGroups: {
    study: 'Учёба',
    reviews: 'Повторения',
    streak: 'Серия и цель',
    fun: 'Весёлые',
    secret: 'Секретные',
  },
  secretBadge: 'Секретный значок',
  secretHint: 'Как его получить — секрет 🤫 Собирай значки дальше!',
  badgeHow: 'Как получить',
  badgeTimes: (n: number) => `Получено ${n} ${ruPlural(n, 'раз', 'раза', 'раз')}`,
  badgeGot: 'Получен',
  badgeFirst: 'Первый раз',
  badgeLast: 'Последний раз',
  badgeNotYet: 'Ещё не получен',
  badgeKeepGoing: 'Собирай дальше, и получишь секретный значок!',
  badgeEvolved: (to: string) => `Превратился в секретный значок ${to}`,
  badgeFrom: (from: string) => `Получен из значка ${from}`,
  wear: 'Носить',
  takeOff: 'Снять',
  worn: 'Носите',
  wearHint: 'Значок, который вы носите, видно в профиле и учителю.',
  celebrateBadge: 'Новый значок!',
  celebrateBadges: 'Новые значки!',
  celebrateSecret: 'Секретный значок!',
  celebrateEvolve: (from: string) => `${from} превратился в новый значок`,
};

export const STRINGS: Record<Lang, Strings> = { uz, ru };
