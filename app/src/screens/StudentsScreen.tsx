import { useCallback, useEffect, useState } from 'react';
import { backend, type StudentInfo } from '../backend';
import type { Strings } from '../i18n';

interface Props {
  t: Strings;
  onBack: () => void;
}

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; students: StudentInfo[] };

function fullName(student: StudentInfo): string {
  return [student.firstName, student.lastName].filter(Boolean).join(' ');
}

/** «сегодня 14:05» или «27 ноя 09:30». Месяцы свои: не во всех телефонах есть узбекские. */
function formatSeen(iso: string, t: Strings): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.toDateString() === new Date().toDateString()) return `${t.today} ${time}`;
  return `${date.getDate()} ${t.months[date.getMonth()]} ${time}`;
}

export default function StudentsScreen({ t, onBack }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      setState({ kind: 'ready', students: await backend.loadStudents() });
    } catch (error) {
      console.error(error);
      setState({ kind: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="page">
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label={t.back} title={t.back}>
          ←
        </button>
        <h1>{t.students}</h1>
      </header>

      {state.kind === 'loading' && <p className="hint">…</p>}

      {state.kind === 'error' && (
        <>
          <p className="hint">{t.loadError}</p>
          <button className="btn primary" onClick={() => void load()}>
            {t.retry}
          </button>
        </>
      )}

      {state.kind === 'ready' && (
        <>
          <p className="hint">
            {state.students.length > 0 ? t.studentsCount(state.students.length) : t.noStudents}
          </p>
          <div className="stack">
            {state.students.map((student) => (
              <div key={student.id} className="card">
                <span className="card-title">
                  {student.badge && <span className="worn-badge">{student.badge} </span>}
                  {fullName(student)}
                  {student.username && <span className="username"> @{student.username}</span>}
                </span>
                <span className="card-sub">
                  {t.wordsLearned}: <b className="num">{student.wordsLearned}</b> · {t.mistakes}:{' '}
                  <b className="num">{student.mistakes}</b>
                </span>
                <span className="card-sub">
                  {t.lastSeen}: {formatSeen(student.lastSeenAt, t)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
