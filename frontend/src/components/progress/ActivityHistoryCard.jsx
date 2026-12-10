import { StatusBadge } from '../../design-system/index.js';

function getDayStateIcon(day) {
  if (day.dayState === 'completed') {
    return { icon: 'check_circle', color: 'text-light-success' };
  }
  if (day.dayState === 'missed') {
    return { icon: 'history', color: 'text-light-error' };
  }
  if (day.dayState === 'rescheduled') {
    return { icon: 'event_repeat', color: 'text-light-primary' };
  }
  if (day.dayState === 'skipped') {
    return { icon: 'skip_next', color: 'text-light-on-surface-variant' };
  }
  if (day.dayState === 'partial') {
    return { icon: 'contrast', color: 'text-light-primary' };
  }
  if (day.dayState === 'today' || day.isToday) {
    return { icon: 'radio_button_checked', color: 'text-light-primary' };
  }
  if (day.isRestDay) {
    return { icon: 'weekend', color: 'text-light-on-surface-variant' };
  }
  return { icon: 'remove', color: 'text-light-on-surface-variant' };
}

export function ActivityHistoryCard({
  visibleDays = [],
  selectedDay = null,
  canGoPrev = false,
  canGoNext = false,
  windowLabel = '',
  onPrevWindow,
  onNextWindow,
  onSelectDate
}) {
  return (
    <article
      data-component-id="card-history"
      data-component-type="card"
      data-component-variant="elevated"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg"
    >
      <header className="flex items-center justify-between gap-gutter-sm flex-wrap">
        <div className="flex flex-col gap-gutter-xs">
          <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
            Activity history
          </h2>
          <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
            {windowLabel ? `${windowLabel} · Select a date to inspect records` : 'Select a date to inspect records'}
          </span>
        </div>

        {(canGoPrev || canGoNext) && (
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              id="btn-history-prev"
              disabled={!canGoPrev}
              onClick={onPrevWindow}
              aria-label="Previous 7 days"
              className="p-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                chevron_left
              </span>
            </button>
            <button
              type="button"
              id="btn-history-next"
              disabled={!canGoNext}
              onClick={onNextWindow}
              aria-label="Next 7 days"
              className="p-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>
        )}
      </header>

      {/* Interactive 7-day selector */}
      <div
        id="history-date-strip"
        className="grid grid-cols-7 gap-gutter-xs"
        role="tablist"
        aria-label="Select date to inspect"
      >
        {visibleDays.map((day) => {
          const active = selectedDay?.date === day.date;
          const iconMeta = getDayStateIcon(day);
          return (
            <button
              key={day.date}
              type="button"
              role="tab"
              aria-selected={active ? 'true' : 'false'}
              onClick={() => onSelectDate(day.date)}
              className={
                active
                  ? 'py-gutter-sm px-gutter-xs min-w-0 rounded border-2 border-light-primary bg-light-secondary-container/40 flex flex-col items-center gap-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
                  : 'py-gutter-sm px-gutter-xs min-w-0 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container flex flex-col items-center gap-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
              }
            >
              <span
                data-design-text-token="label-sm"
                className="font-body text-label-sm text-light-on-surface-variant truncate max-w-full"
              >
                {day.weekdayShort}
              </span>
              <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface tabular-nums">
                {day.dayNum}
              </span>
              <span
                className={`material-symbols-outlined text-body-md ${iconMeta.color}`}
                aria-hidden="true"
              >
                {iconMeta.icon}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Day Records */}
      <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
        <span id="selected-date-heading" data-design-text-token="label-lg" className="font-body text-label-lg text-light-on-surface">
          {selectedDay ? selectedDay.label : 'No date selected'}
        </span>

        <ul id="selected-date-records" className="flex flex-col gap-gutter-sm">
          {!selectedDay || selectedDay.records.length === 0 ? (
            <li className="p-gutter-md rounded bg-light-surface-container-low font-body text-body-sm text-light-on-surface-variant">
              {selectedDay?.isRestDay
                ? 'Scheduled rest day — no commitments due.'
                : 'No activity records logged for this day.'}
            </li>
          ) : (
            selectedDay.records.map((rec) => (
              <li
                key={rec.id}
                className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm flex-wrap"
              >
                <div className="flex flex-col gap-gutter-xs min-w-0">
                  <span data-design-text-token="label-lg" className="font-body text-label-lg text-light-on-surface">
                    {rec.routineName}
                  </span>
                  <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                    {rec.goalTitle} · {rec.effortLabel}
                  </span>
                  {rec.status === 'Minimum completed' && !rec.minimumQualifies && (
                    <span className="font-body text-label-sm text-light-tertiary">
                      Minimum fallback is not enabled for this routine — excluded from adherence &amp; streak credit.
                    </span>
                  )}
                </div>
                <StatusBadge status={rec.status} />
              </li>
            ))
          )}
        </ul>
      </div>
    </article>
  );
}
