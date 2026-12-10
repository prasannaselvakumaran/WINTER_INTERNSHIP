import { Link } from 'react-router-dom';

export function GoalOutcomeProgressCard({ goals = [] }) {
  return (
    <article
      data-component-id="card-goal-progress"
      data-component-type="card"
      data-component-variant="elevated"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
    >
      <header className="flex flex-col gap-gutter-xs">
        <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
          Goal outcomes vs. routine adherence
        </h2>
        <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant text-pretty">
          Showing up for a routine builds consistency, while goal outcomes track real-world milestones separately.
        </p>
      </header>

      {goals.length === 0 ? (
        <div className="p-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col items-start gap-gutter-sm">
          <p className="font-body text-body-md text-light-on-surface-variant">
            No goals match the selected filters yet.
          </p>
          <Link
            to="/goals-routines"
            className="font-body text-label-md text-light-primary hover:underline"
          >
            Open Goals &amp; Routines
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {goals.map((g) => (
            <div
              key={g.goalId}
              className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                <span data-design-text-token="label-lg" className="font-body text-label-lg text-light-on-surface">
                  {g.title}
                </span>
                <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-primary tabular-nums">
                  Routine adherence: {g.routineAdherencePct}% ({g.qualifyingCompletions}/{g.eligibleCount})
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-light-surface-container-high overflow-hidden">
                <div
                  className="h-full bg-light-primary rounded-full transition-all"
                  style={{ width: `${g.routineAdherencePct}%` }}
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm flex-wrap text-body-sm text-light-on-surface-variant">
                  <span>Actual goal outcome: {g.outcome?.label}</span>
                  {g.outcome?.hasTarget && (
                    <span className="font-body text-label-sm text-light-success tabular-nums">
                      Outcome progress: {g.outcome.pct}%
                    </span>
                  )}
                </div>
                {g.outcome?.hasTarget && (
                  <div className="w-full h-1.5 rounded-full bg-light-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-light-success rounded-full transition-all"
                      style={{ width: `${g.outcome.pct}%` }}
                    />
                  </div>
                )}
              </div>

              {g.routines && g.routines.length > 0 && (
                <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant/60">
                  {g.routines.map((r) => (
                    <span
                      key={r.routineId}
                      data-design-text-token="label-sm"
                      className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-label-sm text-light-on-surface-variant tabular-nums"
                    >
                      {r.name}: {r.adherencePct}% ({r.qualifyingCompletions}/{r.eligibleCount})
                      {!r.allowsMinimum ? ' · min disabled' : ''}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
