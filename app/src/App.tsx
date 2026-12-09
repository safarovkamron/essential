import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { todayInTashkent } from '../../shared/schedule.js';
import { goalBonus } from '../../shared/stats.js';
import {
  backend,
  loadWords,
  type BadgeId,
  type DailyGoal,
  type EarnedBadge,
  type Reviews,
  type StatsUpdate,
  type StudentStats,
} from './backend';
import CelebrationPopup, { type Celebration } from './components/Celebration';
import { getUnitWords, progressKey, setWords, type Progress } from './data';
import { isLang, STRINGS, type Lang } from './i18n';
import BooksScreen from './screens/BooksScreen';
import LanguageScreen from './screens/LanguageScreen';
import LessonScreen from './screens/LessonScreen';
import ProfileScreen from './screens/ProfileScreen';
import StudentsScreen from './screens/StudentsScreen';
import UnitsScreen from './screens/UnitsScreen';
import WriteBooksScreen from './screens/WriteBooksScreen';
import WriteScreen from './screens/WriteScreen';
import WriteUnitsScreen from './screens/WriteUnitsScreen';
import { tg } from './tg';

type Screen =
  | { name: 'books' }
  | { name: 'profile' }
  | { name: 'students' }
  | { name: 'units'; book: number }
  | { name: 'lesson'; book: number; unit: number }
  // Режим «Писать слова»
  | { name: 'writeBooks' }
  | { name: 'writeUnits'; book: number }
  | { name: 'write'; book: number; unit: number };

type Status = 'loading' | 'ready' | 'error';

/** Ответы сервера могут прийти не по порядку: из двух версий одного значка берём ту, где он получен больше раз. */
function mergeBadges(prev: EarnedBadge[], next: EarnedBadge[]): EarnedBadge[] {
  const key = (badge: EarnedBadge) => `${badge.id}:${badge.tier}`;
  const byKey = new Map(prev.map((badge) => [key(badge), badge]));
  for (const badge of next) {
    const old = byKey.get(key(badge));
    if (!old || badge.count >= old.count) byKey.set(key(badge), badge);
  }
  return [...byKey.values()];
}

/** Язык, который бот передал в ссылке: ?lang=uz&lang_at=<когда выбран>. */
function languageFromUrl(): { lang: Lang | null; at: number } {
  const params = new URLSearchParams(window.location.search);
  const lang = params.get('lang');
  const at = Number(params.get('lang_at') ?? 0);
  return { lang: isLang(lang) ? lang : null, at: Number.isFinite(at) ? at : 0 };
}

export default function App() {
  const [status, setStatus] = useState<Status>('loading');
  const [lang, setLang] = useState<Lang | null>(null);
  const [progress, setProgress] = useState<Progress>({});
  const [reviews, setReviews] = useState<Reviews>({});
  /** Юниты (progressKey), написанные до конца в режиме «Писать слова». */
  const [written, setWritten] = useState<ReadonlySet<string>>(new Set());
  const [isTeacher, setIsTeacher] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: 'books' });
  const [stats, setStats] = useState<StudentStats | null>(null);
  const [badges, setBadges] = useState<EarnedBadge[]>([]);
  const [wornBadge, setWornBadge] = useState<BadgeId | null>(null);
  /** Праздничные окошки по очереди: цель дня, новый уровень, значки. */
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);
  /** Ученик отвечает на вопросы урока — окошки подождут. */
  const [lessonBusy, setLessonBusy] = useState(false);
  const lessonBusyRef = useRef(false);
  lessonBusyRef.current = lessonBusy;

  const loadAll = useCallback(async () => {
    setStatus('loading');
    try {
      const fromUrl = languageFromUrl();
      const [words, data] = await Promise.all([loadWords(), backend.load(fromUrl.lang, fromUrl.at)]);
      setWords(words);
      setLang(data.lang);
      setProgress(data.progress);
      setReviews(data.reviews);
      setWritten(new Set(data.written));
      setStats(data.stats);
      setBadges(data.badges);
      setWornBadge(data.wornBadge);
      setIsTeacher(data.isTeacher);
      setStatus('ready');
    } catch (error) {
      console.error(error);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const lessonWords = useMemo(
    () => (screen.name === 'lesson' || screen.name === 'write' ? getUnitWords(screen.book, screen.unit) : []),
    [screen],
  );

  const chooseLang = (next: Lang) => {
    setLang(next);
    backend.setLang(next);
  };

  /** Сервер ответил на действие ученика: новые опыт, уровень, цель, серия и значки; праздник, если есть повод. */
  const applyUpdate = (update: StatsUpdate | null) => {
    if (!update) return;
    const { gain, stats: next } = update;
    // Ответы на слова могут прийти не по порядку: опыт только растёт, поэтому старый ответ не перебьёт новый.
    setStats((prev) => (!prev || next.xp >= prev.xp ? next : prev));
    if (update.badges) {
      const collection = update.badges;
      setBadges((prev) => mergeBadges(prev, collection));
    }

    const add: Celebration[] = [];
    if (gain.goalMet) add.push({ kind: 'goal', bonus: goalBonus(next.goal) });
    if (gain.level !== null) add.push({ kind: 'level', level: gain.level });
    const plain = gain.badges.filter((badge) => !badge.from);
    if (plain.length > 0) add.push({ kind: 'badges', badges: plain });
    for (const badge of gain.badges) if (badge.from) add.push({ kind: 'evolve', from: badge.from, to: badge.id });
    if (add.length > 0) setCelebrations((queue) => enqueue(queue, add));
  };

  /**
   * Значки, полученные за одну партию слов, — в одном окошке. Не трогаем только окошко,
   * которое ученик уже видит (первое в очереди, когда урок не занят).
   */
  const enqueue = (queue: Celebration[], add: Celebration[]): Celebration[] => {
    const result = [...queue];
    for (const item of add) {
      const last = result[result.length - 1];
      const lastVisible = result.length === 1 && !lessonBusyRef.current;
      if (item.kind === 'badges' && last?.kind === 'badges' && !lastVisible) {
        result[result.length - 1] = { kind: 'badges', badges: [...last.badges, ...item.badges] };
      } else {
        result.push(item);
      }
    }
    return result;
  };

  const wear = (badge: BadgeId | null) => {
    const before = wornBadge;
    setWornBadge(badge);
    void backend.wear(badge).then((ok) => {
      if (!ok) setWornBadge(before);
    });
  };

  const chooseGoal = (goal: DailyGoal) => {
    setStats((prev) => (prev ? { ...prev, goal } : prev));
    void backend.setGoal(goal).then(applyUpdate);
  };

  const learnWord = (book: number, unit: number, word: string, mistakes: number) => {
    const key = progressKey(book, unit);
    setProgress((prev) => {
      const list = prev[key] ?? [];
      return list.includes(word) ? prev : { ...prev, [key]: [...list, word] };
    });
    void backend.wordLearned(book, unit, word, mistakes).then(applyUpdate);

    // Последнее слово юнита: сервер ставит юнит на повторение с сегодняшнего дня. Показываем план сразу.
    const learned = new Set([...(progress[key] ?? []), word]);
    if (getUnitWords(book, unit).every((w) => learned.has(w.en))) {
      setReviews((prev) =>
        prev[key]
          ? prev
          : { ...prev, [key]: { completedOn: todayInTashkent(), stage: 0, closed: false, disabled: false } },
      );
    }
  };

  /** «Писать слова»: слово написано с первой попытки (hints — открыто букв). Ответ — сколько опыта дали. */
  const writeWord = async (book: number, unit: number, word: string, hints: number) => {
    const update = await backend.wordWritten(book, unit, word, hints);
    applyUpdate(update);
    return update?.gain.xp ?? 0;
  };

  /** «Писать слова»: ошибка или «Показать ответ» — сбрасывает счёт «Грамотея». */
  const missWord = (book: number, unit: number, word: string) => {
    void backend.wordMissed(book, unit, word).then(applyUpdate);
  };

  /** «Писать слова»: юнит написан до конца. Ответ — сколько опыта дали. */
  const writeUnit = async (book: number, unit: number) => {
    const key = progressKey(book, unit);
    setWritten((prev) => (prev.has(key) ? prev : new Set([...prev, key])));
    const update = await backend.unitWritten(book, unit);
    applyUpdate(update);
    return update?.gain.xp ?? 0;
  };

  const resetUnit = (book: number, unit: number) => {
    const key = progressKey(book, unit);
    setProgress((prev) => ({ ...prev, [key]: [] }));
    setReviews((prev) => {
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
    backend.resetUnit(book, unit);
  };

  const setReviewsEnabled = (book: number, unit: number, enabled: boolean) => {
    const key = progressKey(book, unit);
    setReviews((prev) => (prev[key] ? { ...prev, [key]: { ...prev[key], disabled: !enabled } } : prev));
    backend.setReviewsEnabled(book, unit, enabled);
  };

  if (status === 'loading') {
    return (
      <main className="page center loading">
        <div className="emoji">📚</div>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="page center">
        <div className="emoji">📡</div>
        <h1>Xatolik · Ошибка</h1>
        <p className="hint">
          Internetni tekshirib, qayta urinib ko'ring.
          <br />
          Проверьте интернет и попробуйте ещё раз.
        </p>
        <div className="stack">
          <button className="btn primary" onClick={() => void loadAll()}>
            Qayta urinish · Повторить
          </button>
        </div>
      </main>
    );
  }

  if (!lang) return <LanguageScreen onChoose={chooseLang} />;

  const currentLang: Lang = lang;
  const t = STRINGS[currentLang];
  const celebration = celebrations.length > 0 && !lessonBusy ? celebrations[0] : null;

  return (
    <>
      {renderScreen()}
      {celebration && (
        <CelebrationPopup
          t={t}
          lang={currentLang}
          celebration={celebration}
          onClose={() => setCelebrations((queue) => queue.slice(1))}
        />
      )}
    </>
  );

  function renderScreen(): ReactNode {
    switch (screen.name) {
      case 'books':
        return (
          <BooksScreen
            t={t}
            lang={currentLang}
            progress={progress}
            stats={stats}
            isTeacher={isTeacher}
            onLang={chooseLang}
            onOpen={(book) => setScreen({ name: 'units', book })}
            onWrite={() => setScreen({ name: 'writeBooks' })}
            onProfile={() => setScreen({ name: 'profile' })}
            onStudents={() => setScreen({ name: 'students' })}
          />
        );
      case 'profile':
        // Профиль открывается только с панели, а панель есть только вместе с опытом.
        if (!stats) return null;
        return (
          <ProfileScreen
            t={t}
            lang={currentLang}
            stats={stats}
            badges={badges}
            wornBadge={wornBadge}
            name={tg?.initDataUnsafe.user?.first_name ?? null}
            onGoal={chooseGoal}
            onWear={wear}
            onBack={() => setScreen({ name: 'books' })}
          />
        );
      case 'students':
        return <StudentsScreen t={t} onBack={() => setScreen({ name: 'books' })} />;
      case 'units': {
        const { book } = screen;
        return (
          <UnitsScreen
            t={t}
            book={book}
            progress={progress}
            reviews={reviews}
            onBack={() => setScreen({ name: 'books' })}
            onOpen={(unit) => setScreen({ name: 'lesson', book, unit })}
          />
        );
      }
      case 'lesson': {
        const { book, unit } = screen;
        return (
          <LessonScreen
            key={`${book}-${unit}`}
            t={t}
            lang={currentLang}
            unit={unit}
            words={lessonWords}
            learned={progress[progressKey(book, unit)] ?? []}
            review={reviews[progressKey(book, unit)] ?? null}
            onReviewsEnabled={(enabled) => setReviewsEnabled(book, unit, enabled)}
            onLearned={(word, mistakes) => learnWord(book, unit, word, mistakes)}
            onReset={() => resetUnit(book, unit)}
            onExit={() => setScreen({ name: 'units', book })}
            onBusy={setLessonBusy}
          />
        );
      }
      case 'writeBooks':
        return (
          <WriteBooksScreen
            t={t}
            written={written}
            onBack={() => setScreen({ name: 'books' })}
            onOpen={(book) => setScreen({ name: 'writeUnits', book })}
          />
        );
      case 'writeUnits': {
        const { book } = screen;
        return (
          <WriteUnitsScreen
            t={t}
            book={book}
            written={written}
            onBack={() => setScreen({ name: 'writeBooks' })}
            onOpen={(unit) => setScreen({ name: 'write', book, unit })}
          />
        );
      }
      case 'write': {
        const { book, unit } = screen;
        return (
          <WriteScreen
            key={`${book}-${unit}`}
            t={t}
            lang={currentLang}
            unit={unit}
            words={lessonWords}
            onWord={(word, hints) => writeWord(book, unit, word, hints)}
            onMiss={(word) => missWord(book, unit, word)}
            onFinish={() => writeUnit(book, unit)}
            onExit={() => setScreen({ name: 'writeUnits', book })}
            onBusy={setLessonBusy}
          />
        );
      }
    }
  }
}
