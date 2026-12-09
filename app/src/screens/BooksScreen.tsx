import type { StudentStats } from '../backend';
import ProgressBar from '../components/ProgressBar';
import StatsBar from '../components/StatsBar';
import { BOOK_NUMBERS, bookStats, type Progress } from '../data';
import { LANGS, type Lang, type Strings } from '../i18n';

interface Props {
  t: Strings;
  lang: Lang;
  progress: Progress;
  /** null — сервер не прислал (панель не показываем). */
  stats: StudentStats | null;
  isTeacher: boolean;
  onLang: (lang: Lang) => void;
  onOpen: (book: number) => void;
  /** Режим «Писать слова». */
  onWrite: () => void;
  onProfile: () => void;
  onStudents: () => void;
}

export default function BooksScreen({
  t,
  lang,
  progress,
  stats,
  isTeacher,
  onLang,
  onOpen,
  onWrite,
  onProfile,
  onStudents,
}: Props) {
  return (
    <main className="page">
      <header className="top">
        <h1>Essential Words</h1>
        <div className="lang-switch" role="group">
          {LANGS.map((l) => (
            <button
              key={l}
              className={l === lang ? 'active' : ''}
              aria-pressed={l === lang}
              onClick={() => onLang(l)}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>
      {stats && <StatsBar t={t} stats={stats} onOpen={onProfile} />}
      {isTeacher && (
        <button className="card teacher" onClick={onStudents}>
          <span className="card-title">👩‍🏫 {t.students}</span>
          <span className="card-sub">{t.studentsHint}</span>
        </button>
      )}
      <button className="card mode" onClick={onWrite}>
        <span className="card-title">{t.writeMode}</span>
        <span className="card-sub">{t.writeModeHint}</span>
      </button>

      <p className="hint">{t.chooseBook}</p>

      <div className="stack">
        {BOOK_NUMBERS.map((book) => {
          const { total, learned } = bookStats(book, progress);
          return (
            <button key={book} className="card" disabled={total === 0} onClick={() => onOpen(book)}>
              <span className="card-title">Essential {book}</span>
              {total === 0 ? (
                <span className="card-sub">{t.soon}</span>
              ) : (
                <>
                  <span className="card-sub">
                    {t.learned}: {learned} / {total}
                  </span>
                  <ProgressBar value={learned / total} />
                </>
              )}
            </button>
          );
        })}
      </div>
    </main>
  );
}
