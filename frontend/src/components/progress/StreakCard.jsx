function formatWindow(windowObj) {
  if (!windowObj?.startDate || !windowObj?.endDate) return '';
  if (windowObj.startDate === windowObj.endDate) return windowObj.endDate;
  return `${windowObj.startDate} → ${windowObj.endDate}`;
}

function getDayDotMeta(day) {
  if (day.dayState === 'completed') return { label: 'Done', cls: 'bg-light-success-container text-light-on-success-container border-light-success/30' };
  if (day.dayState === 'missed') return { label: 'Miss', cls: 'bg-light-error-container text-light-on-error-container border-light-error/30' };
  if (day.dayState === 'rescheduled') return { label: 'Moved', cls: 'bg-light-secondary-container text-light-on-secondary-container border-light-primary/30' };
  if (day.dayState === 'skipped') return { label: 'Skip', cls: 'bg-light-surface-container text-light-on-surface-variant border-light-outline-variant' };
  if (day.dayState === 'partial') return { label: 'Part', cls: 'bg-light-tertiary-container text-light-on-tertiary-container border-light-tertiary/30' };
  if (day.isRestDay) return { label: 'Rest', cls: 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant' };
  return { label: 'Open', cls: 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant' };
}

export function StreakCard({
  streaks = {},
  recentDays = [],
  selectedDate = null,
  onSelectDate
}) {
  const current = Number(streaks.current ?? 0);
  const best = Number(streaks.best ?? 0);

  return (
    <article
      data-component-id="card-streak"
      data-component-type="card"
      data-component-variant="elevated"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface truncate min-w-0">
          Schedule-aware streaks
        </h2>
        <span
          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded font-body text-label-sm ${
            streaks.active
              ? 'bg-light-success-container text-light-on-success-container'
              : 'bg-light-surface-container text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            local_fire_department
          </span>
          <span data-design-text-token="label-sm">{streaks.active ? 'Active' : 'Building'}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-gutter-sm">
        <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs">
          <span id="streak-current" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface tabular-nums">
            {current} {current === 1 ? 'day' : 'days'}
          </span>
          <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant">
            Current streak
          </span>
          {streaks.currentWindow && (
            <button
              type="button"
              onClick={() => onSelectDate && onSelectDate(streaks.currentWindow.endDate)}
              className="text-left font-body text-label-sm text-light-primary hover:underline mt-gutter-xs"
            >
              {formatWindow(streaks.currentWindow)}
            </button>
          )}
        </div>

        <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs">
          <span id="streak-best" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface tabular-nums">
            {best} {best === 1 ? 'day' : 'days'}
          </span>
          <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant">
            Personal best
          </span>
          {streaks.bestWindow && (
            <button
              type="button"
              onClick={() => onSelectDate && onSelectDate(streaks.bestWindow.endDate)}
              className="text-left font-body text-label-sm text-light-primary hover:underline mt-gutter-xs"
            >
              Jump to {streaks.bestWindow.endDate}
            </button>
          )}
        </div>
      </div>

      {recentDays.length > 0 && (
        <div className="flex flex-col gap-gutter-xs">
          <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant">
            Streak timeline (click day to inspect)
          </span>
          <div id="streak-history-nav" className="grid grid-cols-7 gap-gutter-xs">
            {recentDays.map((day) => {
              const meta = getDayDotMeta(day);
              const isSelected = day.date === selectedDate;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onSelectDate && onSelectDate(day.date)}
                  aria-label={`${day.label}: ${meta.label}`}
                  className={`py-gutter-xs px-1 rounded border flex flex-col items-center gap-0.5 font-body text-label-sm transition-colors duration-state-change ${
                    meta.cls
                  } ${isSelected ? 'ring-2 ring-light-primary' : ''}`}
                >
                  <span className="truncate max-w-full">{day.weekdayShort}</span>
                  <span className="tabular-nums text-[11px]">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center gap-gutter-xs flex-wrap">
        {streaks.milestoneReached && (
          <span className="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
            {streaks.milestoneReached}
          </span>
        )}
        {streaks.nextMilestone && (
          <span className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container text-light-on-surface-variant font-body text-label-sm">
            {streaks.nextMilestone}
          </span>
        )}
      </div>

      <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant text-pretty">
        {streaks.explanation ||
          'Streaks count scheduled days only. Rest days and paused routines never break consistency, and minimum-version completions count only when allowed by the routine.'}
      </p>
    </article>
  );
}
