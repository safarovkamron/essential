import { bookUnits, getUnitWords, progressKey, UNITS_PER_BOOK } from '../data';
import type { Strings } from '../i18n';

interface Props {
  t: Strings;
  book: number;
  /** Юниты (progressKey), написанные до конца хотя бы раз. */
  written: ReadonlySet<string>;
  onBack: () => void;
  onOpen: (unit: number) => void;
}

const UNITS = Array.from({ length: UNITS_PER_BOOK }, (_, i) => i + 1);

/** «Писать слова»: выбор юнита или случайный юнит книги. */
export default function WriteUnitsScreen({ t, book, written, onBack, onOpen }: Props) {
  const units = bookUnits(book);
  const openRandom = () => onOpen(units[Math.floor(Math.random() * units.length)]);

  return (
    <main className="page">
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label={t.back} title={t.back}>
          ←
        </button>
        <h1>Essential {book}</h1>
      </header>
      <p className="hint">{t.writeRules}</p>

      <button className="btn primary random-unit" disabled={units.length === 0} onClick={openRandom}>
        {t.randomUnit}
      </button>

      <p className="hint">{t.chooseUnit}</p>
      <div className="grid">
        {UNITS.map((unit) => {
          const total = getUnitWords(book, unit).length;
          const done = written.has(progressKey(book, unit));
          return (
            <button
              key={unit}
              className={done ? 'tile done' : 'tile'}
              disabled={total === 0}
              onClick={() => onOpen(unit)}
            >
              <span className="tile-title">Unit {unit}</span>
              {done && <span className="tile-sub">✍️ ✓</span>}
            </button>
          );
        })}
      </div>
    </main>
  );
}
