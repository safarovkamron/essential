import { badgeDef } from '../../../shared/badges.js';
import { DAILY_GOALS, goalBonus } from '../../../shared/stats.js';
import type { BadgeId, DailyGoal, EarnedBadge, StudentStats } from '../backend';
import { BadgesPanel } from '../components/Badges';
import ProgressBar from '../components/ProgressBar';
import type { Lang, Strings } from '../i18n';

interface Props {
  t: Strings;
  lang: Lang;
  stats: StudentStats;
  badges: EarnedBadge[];
  /** Значок, который ученик носит. */
  wornBadge: BadgeId | null;
  /** Имя из Telegram (в обычном браузере его нет). */
  name: string | null;
  onGoal: (goal: DailyGoal) => void;
  onWear: (badge: BadgeId | null) => void;
  onBack: () => void;
}

/** Профиль: уровень, серия с заморозкой, выбор цели дня и значки. */
export default function ProfileScreen({ t, lang, stats, badges, wornBadge, name, onGoal, onWear, onBack }: Props) {
  const { level, levelXp, levelCost, todayXp, goal } = stats;

  return (
    <main className="page">
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label={t.back} title={t.back}>
          ←
        </button>
        <h1>
          {wornBadge && <span className="worn-badge">{badgeDef(wornBadge).emoji} </span>}
          {name ?? t.profile}
        </h1>
      </header>

      <div className="stack profile">
        <section className="panel">
          <div className="panel-head">
            <span className="panel-title">⭐ {t.level(level)}</span>
            <span className="panel-side">{stats.xp} ⭐</span>
          </div>
          <ProgressBar value={levelXp / levelCost} />
          <p className="panel-text">{t.toNextLevel(levelCost - levelXp, level + 1)}</p>
        </section>

        <section className="panel">
          <div className="panel-head">
            <span className="panel-title">🔥 {t.streakDays(stats.streak)}</span>
          </div>
          <p className="panel-text">{stats.streakToday ? t.streakToday : t.streakHowTo}</p>
          <p className="panel-text">{stats.freezeReady ? t.freezeReady : t.freezeUsed(stats.freezeReadyIn)}</p>
        </section>

        <section className="panel">
          <div className="panel-head">
            <span className="panel-title">🎯 {t.goalTitle}</span>
            <span className={stats.goalMet ? 'panel-side done' : 'panel-side'}>
              {Math.min(todayXp, goal)} / {goal} ⭐
            </span>
          </div>
          <ProgressBar value={todayXp / goal} />
          <p className="panel-text">{stats.goalMet ? t.goalDone : t.goalLeft(goal - todayXp)}</p>

          <div className="goal-options" role="radiogroup" aria-label={t.goalTitle}>
            {DAILY_GOALS.map((option) => (
              <button
                key={option}
                role="radio"
                aria-checked={option === goal}
                className={option === goal ? 'goal-option active' : 'goal-option'}
                onClick={() => option !== goal && onGoal(option)}
              >
                <span className="goal-name">{t.goalNames[option]}</span>
                <span className="goal-sub">
                  {option} ⭐ · {t.goalHints[option]}
                </span>
                <span className="goal-bonus">+{goalBonus(option)} ⭐</span>
              </button>
            ))}
          </div>
          <p className="panel-text small">{t.goalBonusNote}</p>
        </section>

        <BadgesPanel t={t} lang={lang} earned={badges} worn={wornBadge} onWear={onWear} />
      </div>
    </main>
  );
}
