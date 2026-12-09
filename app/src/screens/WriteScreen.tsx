import { useEffect, useRef, useState, type FormEvent } from 'react';
import ProgressBar from '../components/ProgressBar';
import { translation, type Word } from '../data';
import type { Lang, Strings } from '../i18n';
import { speak } from '../speech';
import { haptic } from '../tg';
import { CORRECT_DELAY_MS, useLater } from '../useLater';
import {
  afterWrite,
  firstWriteTasks,
  isCorrectWriting,
  maskWord,
  MAX_HINTS,
  nextHint,
  type WriteTask,
} from '../writing';

interface Props {
  t: Strings;
  lang: Lang;
  unit: number;
  words: Word[];
  /** Слово написано правильно с первой попытки; hints — сколько букв открыто. Ответ — сколько опыта дали. */
  onWord: (word: string, hints: number) => Promise<number>;
  /** Ошибка или «Показать ответ» — для «Грамотея» (счёт слов подряд сбрасывается). */
  onMiss: (word: string) => void;
  /** Юнит написан до конца. Ответ — сколько опыта за это дали. */
  onFinish: () => Promise<number>;
  onExit: () => void;
  /** Ученик пишет слова — праздничные окошки подождут до конца юнита. */
  onBusy: (busy: boolean) => void;
}

/**
 * «Писать слова»: ученик видит перевод и пишет слово по-английски. Сначала видно только число букв
 * («_ _ _ _»); кнопка «Открыть букву» — первая буква, потом последняя, потом одна случайная.
 * Чем больше букв открыто, тем меньше ⭐ за слово (writeWordXp в shared/stats.ts).
 * Ошибка или «Показать ответ» — 0 ⭐, слово вернётся один раз в конце; вторая ошибка — идём дальше.
 * «Грамотей» — слова подряд с первой попытки и не больше 2 открытых букв; считает сервер.
 */
export default function WriteScreen({ t, lang, unit, words, onWord, onMiss, onFinish, onExit, onBusy }: Props) {
  const [queue, setQueue] = useState(() => firstWriteTasks(words));
  /** Сколько слов написано правильно с первой попытки. */
  const [right, setRight] = useState(0);
  /** Сколько опыта получено за этот проход. */
  const [xp, setXp] = useState(0);
  /** Номер прохода: «Написать ещё раз» начинает новый. */
  const [pass, setPass] = useState(1);
  const finishedPass = useRef(0);
  const finished = queue.length === 0;

  useEffect(() => onBusy(!finished), [finished, onBusy]);
  useEffect(() => () => onBusy(false), [onBusy]);

  // Юнит написан: сообщаем серверу один раз за проход.
  useEffect(() => {
    if (!finished || finishedPass.current === pass) return;
    finishedPass.current = pass;
    void onFinish().then((gained) => setXp((sum) => sum + gained));
  }, [finished, pass, onFinish]);

  const checked = (correct: boolean, hints: number) => {
    const task = queue[0];
    if (!correct) onMiss(task.word.en);
    if (!correct || task.retry) return;
    setRight((n) => n + 1);
    void onWord(task.word.en, hints).then((gained) => setXp((sum) => sum + gained));
  };

  const next = (correct: boolean) => setQueue((current) => afterWrite(current, correct));

  const restart = () => {
    setQueue(firstWriteTasks(words));
    setRight(0);
    setXp(0);
    setPass((n) => n + 1);
  };

  const remaining = new Set(queue.map((task) => task.word.en)).size;

  return (
    <main className="lesson">
      <div className="lesson-top">
        <button className="icon-btn" onClick={onExit} aria-label={t.close} title={t.close}>
          ✕
        </button>
        <ProgressBar value={words.length > 0 ? (words.length - remaining) / words.length : 0} />
      </div>

      {finished ? (
        <>
          <div className="lesson-body finished">
            <div className="emoji">✍️</div>
            <h1>{t.writeDone(unit)}</h1>
            <p className="hint">{t.writeScore(right, words.length)}</p>
            {xp > 0 && <p className="write-xp">{t.writeXp(xp)}</p>}
          </div>
          <div className="lesson-bottom">
            <button className="btn primary" onClick={onExit}>
              {t.backToUnits}
            </button>
            <button className="btn ghost" onClick={restart}>
              {t.writeAgain}
            </button>
          </div>
        </>
      ) : (
        <WriteTaskView key={queue[0].id} t={t} lang={lang} task={queue[0]} onChecked={checked} onNext={next} />
      )}
    </main>
  );
}

interface TaskProps {
  t: Strings;
  lang: Lang;
  task: WriteTask;
  /** Ответ проверен (сразу, до перехода дальше); hints — сколько букв открыто подсказкой. */
  onChecked: (correct: boolean, hints: number) => void;
  onNext: (correct: boolean) => void;
}

function WriteTaskView({ t, lang, task, onChecked, onNext }: TaskProps) {
  const [value, setValue] = useState('');
  const [result, setResult] = useState<'correct' | 'wrong' | null>(null);
  /** Открытые подсказкой буквы (номера в слове). */
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const later = useLater();

  useEffect(() => inputRef.current?.focus(), []);

  const hint = nextHint(task.word.en, revealed);
  const openLetter = () => {
    if (hint === null || result !== null) return;
    setRevealed(new Set([...revealed, hint]));
    inputRef.current?.focus();
  };

  const finish = (correct: boolean) => {
    setResult(correct ? 'correct' : 'wrong');
    haptic(correct ? 'success' : 'error');
    speak(task.word.en);
    onChecked(correct, revealed.size);
    if (correct) later(() => onNext(true), CORRECT_DELAY_MS);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (result === 'wrong') onNext(false);
    else if (result === null && value.trim()) finish(isCorrectWriting(value, task.word));
  };

  return (
    <form className="lesson-form" onSubmit={submit}>
      <div className="lesson-body">
        <p className="label">{t.typeEnglish}</p>
        <div className="prompt">
          <span className="prompt-text">{translation(task.word, lang)}</span>
        </div>
        <p className="write-hint">{maskWord(task.word.en, revealed)}</p>
        {result === null && (
          <button
            type="button"
            className="hint-btn"
            disabled={hint === null}
            // Не забираем фокус у поля ввода, чтобы клавиатура на телефоне не закрывалась.
            onPointerDown={(event) => event.preventDefault()}
            onClick={openLetter}
          >
            {t.openLetter(hint === null ? 0 : MAX_HINTS - revealed.size)}
          </button>
        )}
        <input
          ref={inputRef}
          className={result ? `answer-input ${result}` : 'answer-input'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          readOnly={result !== null}
          placeholder={t.typeHere}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
        />
        {result === 'correct' && <p className="feedback correct">{t.correct}</p>}
        {result === 'wrong' && (
          <p className="feedback wrong">
            {t.correctAnswer} <b>{task.word.en}</b>
          </p>
        )}
      </div>
      <div className="lesson-bottom">
        {result === null && (
          <>
            <button type="submit" className="btn primary" disabled={!value.trim()}>
              {t.check}
            </button>
            <button type="button" className="btn ghost" onClick={() => finish(false)}>
              {t.showAnswer}
            </button>
          </>
        )}
        {result === 'wrong' && (
          <button type="submit" className="btn primary">
            {t.continue}
          </button>
        )}
      </div>
    </form>
  );
}
