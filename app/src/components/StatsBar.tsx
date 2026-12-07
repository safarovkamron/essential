import type { StudentStats } from '../backend';
import type { Strings } from '../i18n';

interface Props {
  t: Strings;
  stats: StudentStats;
  onOpen: () => void;
}

/** Панель на главном экране: серия, уровень и цель дня. Нажатие открывает профиль. */
export default function StatsBar({ t, stats, onOpen }: Props) {
  const today = Math.min(stats.todayXp, stats.goal);
  return (
    <button className="stats-bar" onClick={onOpen} aria-label={t.profile} title={t.profile}>
      {/* Сегодня ещё не засчитано — огонёк бледный. */}
      <span className={stats.streakToday ? 'stat' : 'stat dim'}>🔥 {stats.streak}</span>
      <span className="stat">⭐ {stats.level}</span>
      <span className={stats.goalMet ? 'stat done' : 'stat'}>
        🎯 {today}/{stats.goal}
      </span>
      <span className="stat-more" aria-hidden="true">
        ›
      </span>
    </button>
  );
}
