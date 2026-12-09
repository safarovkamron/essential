import ProgressBar from '../components/ProgressBar';
import { BOOK_NUMBERS, bookUnits, progressKey } from '../data';
import type { Strings } from '../i18n';

interface Props {
  t: Strings;
  /** Юниты (progressKey), написанные до конца хотя бы раз. */
  written: ReadonlySet<string>;
  onBack: () => void;
  onOpen: (book: number) => void;
}

/** «Писать слова»: выбор книги. */
export default function WriteBooksScreen({ t, written, onBack, onOpen }: Props) {
  return (
    <main className="page">
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label={t.back} title={t.back}>
          ←
        </button>
        <h1>{t.writeMode}</h1>
      </header>
      <p className="hint">{t.writeModeHint}</p>

      <div className="stack">
        {BOOK_NUMBERS.map((book) => {
          const units = bookUnits(book);
          const done = units.filter((unit) => written.has(progressKey(book, unit))).length;
          return (
            <button key={book} className="card" disabled={units.length === 0} onClick={() => onOpen(book)}>
              <span className="card-title">Essential {book}</span>
              {units.length === 0 ? (
                <span className="card-sub">{t.soon}</span>
              ) : (
                <>
                  <span className="card-sub">{t.writtenUnits(done, units.length)}</span>
                  <ProgressBar value={done / units.length} />
                </>
              )}
            </button>
          );
        })}
      </div>
    </main>
  );
}
