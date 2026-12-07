import { useCallback, useEffect, useMemo, useState } from 'react';
import { todayInTashkent } from '../../shared/schedule.js';
import { backend, loadWords, type Reviews } from './backend';
import { getUnitWords, progressKey, setWords, type Progress } from './data';
import { isLang, STRINGS, type Lang } from './i18n';
import BooksScreen from './screens/BooksScreen';
import LanguageScreen from './screens/LanguageScreen';
import LessonScreen from './screens/LessonScreen';
import StudentsScreen from './screens/StudentsScreen';
import UnitsScreen from './screens/UnitsScreen';

type Screen =
  | { name: 'books' }
  | { name: 'students' }
  | { name: 'units'; book: number }
  | { name: 'lesson'; book: number; unit: number };

type Status = 'loading' | 'ready' | 'error';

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
  const [isTeacher, setIsTeacher] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: 'books' });

  const loadAll = useCallback(async () => {
    setStatus('loading');
    try {
      const fromUrl = languageFromUrl();
      const [words, data] = await Promise.all([loadWords(), backend.load(fromUrl.lang, fromUrl.at)]);
      setWords(words);
      setLang(data.lang);
      setProgress(data.progress);
      setReviews(data.reviews);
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
    () => (screen.name === 'lesson' ? getUnitWords(screen.book, screen.unit) : []),
    [screen],
  );

  const chooseLang = (next: Lang) => {
    setLang(next);
    backend.setLang(next);
  };

  const learnWord = (book: number, unit: number, word: string, mistakes: number) => {
    const key = progressKey(book, unit);
    setProgress((prev) => {
      const list = prev[key] ?? [];
      return list.includes(word) ? prev : { ...prev, [key]: [...list, word] };
    });
    backend.wordLearned(book, unit, word, mistakes);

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

  const t = STRINGS[lang];

  switch (screen.name) {
    case 'books':
      return (
        <BooksScreen
          t={t}
          lang={lang}
          progress={progress}
          isTeacher={isTeacher}
          onLang={chooseLang}
          onOpen={(book) => setScreen({ name: 'units', book })}
          onStudents={() => setScreen({ name: 'students' })}
        />
      );
    case 'students':
      return <StudentsScreen t={t} onBack={() => setScreen({ name: 'books' })} />;
    case 'units':
      return (
        <UnitsScreen
          t={t}
          book={screen.book}
          progress={progress}
          reviews={reviews}
          onBack={() => setScreen({ name: 'books' })}
          onOpen={(unit) => setScreen({ name: 'lesson', book: screen.book, unit })}
        />
      );
    case 'lesson':
      return (
        <LessonScreen
          key={`${screen.book}-${screen.unit}`}
          t={t}
          lang={lang}
          unit={screen.unit}
          words={lessonWords}
          learned={progress[progressKey(screen.book, screen.unit)] ?? []}
          review={reviews[progressKey(screen.book, screen.unit)] ?? null}
          onReviewsEnabled={(enabled) => setReviewsEnabled(screen.book, screen.unit, enabled)}
          onLearned={(word, mistakes) => learnWord(screen.book, screen.unit, word, mistakes)}
          onReset={() => resetUnit(screen.book, screen.unit)}
          onExit={() => setScreen({ name: 'units', book: screen.book })}
        />
      );
  }
}
