import { reviewDates } from '../../../shared/schedule.js';
import type { ReviewInfo } from '../backend';
import type { Strings } from '../i18n';

interface Props {
  t: Strings;
  review: ReviewInfo;
  onEnabled: (enabled: boolean) => void;
}

/** «8 дек». Месяцы свои: не во всех телефонах есть узбекские. */
function shortDate(date: string, t: Strings): string {
  const [, month, day] = date.split('-').map(Number);
  return `${day} ${t.months[month - 1]}`;
}

/** План повторений выученного юнита: даты (пройденные — ✓) и кнопка, чтобы отключить или включить их. */
export default function ReviewPlan({ t, review, onEnabled }: Props) {
  if (review.closed) {
    return (
      <div className="review-card closed">
        <div className="review-title">{t.unitClosed}</div>
      </div>
    );
  }

  if (review.disabled) {
    return (
      <div className="review-card">
        <div className="review-title">{t.reviewsOff}</div>
        <p className="review-text">{t.reviewsOffHint}</p>
        <button className="btn ghost" onClick={() => onEnabled(true)}>
          {t.enableReviews}
        </button>
      </div>
    );
  }

  return (
    <div className="review-card">
      <div className="review-title">{t.reviewsTitle}</div>
      <p className="review-text">{t.reviewsHint}</p>
      <ol className="review-dates">
        {reviewDates(review.completedOn).map((date, i) => (
          <li key={date} className={i < review.stage ? 'done' : i === review.stage ? 'next' : undefined}>
            {i < review.stage ? '✓ ' : ''}
            {shortDate(date, t)}
          </li>
        ))}
      </ol>
      <button className="btn ghost" onClick={() => onEnabled(false)}>
        {t.disableReviews}
      </button>
    </div>
  );
}
