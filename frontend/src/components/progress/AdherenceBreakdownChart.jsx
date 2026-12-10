export function AdherenceBreakdownChart({
  days = [],
  selectedDate = null,
  onSelectDate
}) {
  const hasAnyCommitments = days.some((d) => (d.counts?.total || 0) > 0);

  if (days.length === 0 || !hasAnyCommitments) {
    return (
      <div
        id="adherence-daily-chart-empty"
        className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-md text-center font-body text-body-sm text-light-on-surface-variant"
      >
        No scheduled commitments logged in this period yet. Daily follow-through bars appear once activity is recorded.
      </div>
    );
  }

  const maxTotal = Math.max(1, ...days.map((d) => d.counts?.total || 0));

  return (
    <div id="adherence-daily-chart" className="flex flex-col gap-gutter-sm pt-gutter-xs">
      <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant">
          Daily follow-through breakdown (tap a day to inspect)
        </span>
        <div className="flex items-center gap-gutter-md flex-wrap font-body text-label-sm text-light-on-surface-variant">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-light-success inline-block" aria-hidden="true" />
            Done
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-light-primary inline-block" aria-hidden="true" />
            Min
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-light-tertiary inline-block" aria-hidden="true" />
            Partial
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-light-outline inline-block" aria-hidden="true" />
            Skip
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-light-error inline-block" aria-hidden="true" />
            Miss
          </span>
        </div>
      </div>

      <div
        className="grid gap-gutter-xs items-end"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((day) => {
          const counts = day.counts || {};
          const total = counts.total || 0;
          const isSelected = day.date === selectedDate;
          const heightPct = total > 0 ? Math.max(18, Math.round((total / maxTotal) * 100)) : 8;

          const segments = [
            { key: 'completed', count: counts.completed || 0, cls: 'bg-light-success' },
            { key: 'minimum', count: counts.qualifyingMinimumCompleted || 0, cls: 'bg-light-primary' },
            {
              key: 'partial',
              count: (counts.partiallyCompleted || 0) + ((counts.minimumCompleted || 0) - (counts.qualifyingMinimumCompleted || 0)),
              cls: 'bg-light-tertiary'
            },
            { key: 'skipped', count: counts.skipped || 0, cls: 'bg-light-outline' },
            { key: 'missed', count: counts.missed || 0, cls: 'bg-light-error' },
            {
              key: 'other',
              count: (counts.rescheduled || 0) + (counts.pending || 0) + (counts.upcoming || 0),
              cls: 'bg-light-secondary-container'
            }
          ].filter((s) => s.count > 0);

          const ariaLabel = `${day.label}: ${counts.completed || 0} completed, ${
            counts.minimumCompleted || 0
          } minimum, ${counts.partiallyCompleted || 0} partial, ${counts.skipped || 0} skipped, ${
            counts.missed || 0
          } missed, ${counts.rescheduled || 0} rescheduled`;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate && onSelectDate(day.date)}
              aria-label={ariaLabel}
              aria-pressed={isSelected ? 'true' : 'false'}
              className={`flex flex-col items-center gap-gutter-xs p-gutter-xs rounded transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                isSelected ? 'bg-light-secondary-container/40' : 'hover:bg-light-surface-container-low'
              }`}
            >
              <div className="w-full h-16 flex items-end justify-center">
                {total === 0 ? (
                  <div
                    className="w-full max-w-[28px] h-1.5 rounded-full bg-light-surface-container-high"
                    title={day.isRestDay ? 'Rest day' : 'No activity'}
                  />
                ) : (
                  <div
                    className="w-full max-w-[28px] rounded overflow-hidden flex flex-col-reverse bg-light-surface-container-high"
                    style={{ height: `${heightPct}%` }}
                  >
                    {segments.map((seg) => (
                      <div
                        key={seg.key}
                        className={`w-full ${seg.cls}`}
                        style={{ height: `${Math.round((seg.count / total) * 100)}%` }}
                      />
                    ))}
                  </div>
                )}
              </div>
              <span
                data-design-text-token="label-sm"
                className={`font-body text-label-sm truncate max-w-full tabular-nums ${
                  isSelected ? 'text-light-primary' : 'text-light-on-surface-variant'
                }`}
              >
                {day.weekdayShort} {day.dayNum}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
