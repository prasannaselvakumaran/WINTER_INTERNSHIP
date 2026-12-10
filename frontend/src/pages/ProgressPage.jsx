import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { progressApi } from '../api/progressApi.js';
import { formatUserDate } from '../utils/dateFormat.js';
import { AppShell } from '../layouts/AppShell.jsx';
import { AlertBanner, Button } from '../design-system/index.js';
import { AdherenceBreakdownChart } from '../components/progress/AdherenceBreakdownChart.jsx';
import { ActivityHistoryCard } from '../components/progress/ActivityHistoryCard.jsx';
import { GoalOutcomeProgressCard } from '../components/progress/GoalOutcomeProgressCard.jsx';
import { StreakCard } from '../components/progress/StreakCard.jsx';
import { InsightsCard } from '../components/progress/InsightsCard.jsx';
import { WeeklyReflectionCard } from '../components/progress/WeeklyReflectionCard.jsx';

export function ProgressPage() {
  const { user } = useAuth();
  const [range, setRange] = useState('7');
  const [goalId, setGoalId] = useState('all');
  const [routineId, setRoutineId] = useState('all');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedDate, setSelectedDate] = useState(null);
  const [windowStartIndex, setWindowStartIndex] = useState(0);
  const pendingFocusDateRef = useRef(null);

  useEffect(() => {
    document.title = 'Progress — GoalSync';
  }, []);

  const fetchProgress = useCallback(async () => {
    setLoadError('');
    try {
      const result = await progressApi.getProgress({
        range,
        goalId,
        routineId
      });
      setData(result);
      const days = result?.dailyHistory || [];
      const defaultStart = Math.max(0, days.length - 7);
      const focusDate = pendingFocusDateRef.current;
      pendingFocusDateRef.current = null;

      if (focusDate && days.some((d) => d.date === focusDate)) {
        const idx = days.findIndex((d) => d.date === focusDate);
        setWindowStartIndex(Math.min(defaultStart, Math.max(0, idx - (idx % 7))));
        setSelectedDate(focusDate);
      } else {
        setWindowStartIndex(defaultStart);
        setSelectedDate(days.length > 0 ? days[days.length - 1].date : null);
      }
    } catch (err) {
      setLoadError(err?.message || 'Unable to load progress analytics.');
    } finally {
      setLoading(false);
    }
  }, [range, goalId, routineId]);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  function handleRangeChange(nextRange) {
    setRange(nextRange);
    setLoading(true);
  }

  function handleGoalFilterChange(nextGoalId) {
    setGoalId(nextGoalId);
    setRoutineId('all');
    setLoading(true);
  }

  function handleRoutineFilterChange(nextRoutineId) {
    setRoutineId(nextRoutineId);
    setLoading(true);
  }

  function handleSelectDate(dateStr) {
    const days = data?.dailyHistory || [];
    const idx = days.findIndex((d) => d.date === dateStr);
    if (idx !== -1) {
      if (idx < windowStartIndex || idx >= windowStartIndex + 7) {
        const clampedStart = Math.min(Math.max(0, days.length - 7), Math.max(0, idx - 3));
        setWindowStartIndex(clampedStart);
      }
      setSelectedDate(dateStr);
      return;
    }

    // Streak jump outside current 7/14-day view: expand date range cleanly via single effect fetch
    if (range !== '30') {
      pendingFocusDateRef.current = dateStr;
      setRange('30');
      setLoading(true);
    }
  }

  function handlePrevWindow() {
    const days = data?.dailyHistory || [];
    const nextStart = Math.max(0, windowStartIndex - 7);
    setWindowStartIndex(nextStart);
    const slice = days.slice(nextStart, nextStart + 7);
    if (slice.length > 0) setSelectedDate(slice[slice.length - 1].date);
  }

  function handleNextWindow() {
    const days = data?.dailyHistory || [];
    const maxStart = Math.max(0, days.length - 7);
    const nextStart = Math.min(maxStart, windowStartIndex + 7);
    setWindowStartIndex(nextStart);
    const slice = days.slice(nextStart, nextStart + 7);
    if (slice.length > 0) setSelectedDate(slice[slice.length - 1].date);
  }

  async function handleSaveReflection(payload) {
    const res = await progressApi.saveReflection(payload);
    setData((prev) =>
      prev
        ? {
            ...prev,
            reflection: res.reflection
          }
        : prev
    );
    return res;
  }

  const days = data?.dailyHistory || [];
  const safeStart = Math.max(0, Math.min(windowStartIndex, Math.max(0, days.length - 7)));
  const visibleDays = days.slice(safeStart, safeStart + 7);
  const selectedDay = days.find((d) => d.date === selectedDate) || visibleDays[visibleDays.length - 1] || null;
  const canGoPrev = safeStart > 0;
  const canGoNext = safeStart + 7 < days.length;
  const windowLabel =
    visibleDays.length > 0
      ? `${visibleDays[0].label.replace(/ \((Today|Rest day)\)/, '')} – ${visibleDays[
          visibleDays.length - 1
        ].label.replace(/ \((Today|Rest day)\)/, '')}`
      : '';

  const summary = data?.summary || {
    totalScheduled: 0,
    completed: 0,
    minimumCompleted: 0,
    qualifyingMinimumCompleted: 0,
    nonQualifyingMinimumCompleted: 0,
    partiallyCompleted: 0,
    skipped: 0,
    missed: 0,
    rescheduled: 0,
    eligible: 0,
    qualifyingTotal: 0,
    adherencePct: 0,
    formula:
      'Calculated as (Fully completed + Qualifying minimum-version completed) ÷ Eligible scheduled commitments. Rest days, unlogged upcoming items, and rescheduled commitments are excluded.'
  };

  const goalsList = data?.filters?.goals || [];
  const routinesList = data?.filters?.routines || [];

  const goToTodayLink = (
    <Link
      to="/today"
      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        today
      </span>
      <span data-design-text-token="label-md">Go to Today</span>
    </Link>
  );

  return (
    <AppShell topBadgeIcon="lock" topBadgeLabel="Private check-ins" topRightContent={goToTodayLink}>
      {/* Page Header + Filters */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface">
            Progress
          </h1>
          <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
            Evaluate your follow-through, inspect daily check-ins, and spot what to adjust next week.
          </p>
          {data?.startDate && data?.endDate && (
            <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-primary">
              {range === '7' ? 'Weekly view' : range === '14' ? '2-week view' : 'Monthly view'} ·{' '}
              {formatUserDate(data.startDate, {
                dateFormat: user?.dateFormat || 'YYYY-MM-DD',
                timeZone: user?.timezone || 'UTC'
              })}{' '}
              to{' '}
              {formatUserDate(data.endDate, {
                dateFormat: user?.dateFormat || 'YYYY-MM-DD',
                timeZone: user?.timezone || 'UTC'
              })}
            </span>
          )}
        </div>

        <div className="flex items-center gap-gutter-sm flex-wrap">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="date-range-select" className="sr-only">
              Date range
            </label>
            <select
              id="date-range-select"
              value={range}
              onChange={(e) => handleRangeChange(e.target.value)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              <option value="7">Last 7 days</option>
              <option value="14">Last 14 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="goal-filter-select" className="sr-only">
              Filter by goal
            </label>
            <select
              id="goal-filter-select"
              value={goalId}
              onChange={(e) => handleGoalFilterChange(e.target.value)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              <option value="all">All goals</option>
              {goalsList.map((g) => (
                <option key={g.id} value={String(g.id)}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="routine-filter-select" className="sr-only">
              Filter by routine
            </label>
            <select
              id="routine-filter-select"
              value={routineId}
              onChange={(e) => handleRoutineFilterChange(e.target.value)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              <option value="all">All routines</option>
              {routinesList.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading ? (
        <div
          role="status"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
        >
          Loading progress analytics…
        </div>
      ) : loadError ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl flex flex-col items-start gap-gutter-md">
          <AlertBanner variant="error" className="w-full">
            {loadError}
          </AlertBanner>
          <Button
            variant="primary"
            onClick={() => {
              setLoading(true);
              fetchProgress();
            }}
          >
            Retry
          </Button>
        </div>
      ) : (
        <>
          {/* Overall Accountability Summary (All 6 states strictly separated) */}
          <section aria-labelledby="overall-summary-heading" className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
              <h2 id="overall-summary-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                Overall accountability summary
              </h2>
              <span
                id="m-scheduled-pill"
                data-design-text-token="label-md"
                className="px-gutter-md py-gutter-xs rounded bg-light-surface-container text-light-on-surface font-body text-label-md tabular-nums"
              >
                {summary.totalScheduled} scheduled commitments
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-gutter-md items-stretch">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full">
                <span id="m-completed" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-success tabular-nums">
                  {summary.completed}
                </span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  Fully completed
                </span>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full">
                <span id="m-minimum" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-primary tabular-nums">
                  {summary.minimumCompleted}
                </span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  Minimum version
                </span>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full">
                <span id="m-partial" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                  {summary.partiallyCompleted}
                </span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  Partially completed
                </span>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full">
                <span id="m-skipped" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface-variant tabular-nums">
                  {summary.skipped}
                </span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  Skipped
                </span>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full">
                <span id="m-missed" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-error tabular-nums">
                  {summary.missed}
                </span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  Missed
                </span>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full">
                <span id="m-rescheduled" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-primary tabular-nums">
                  {summary.rescheduled}
                </span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  Rescheduled
                </span>
              </div>
            </div>
          </section>

          {/* Main Grid: Adherence + History + Goal Outcomes | Streaks + Insights + Reflection */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-xl items-start">
            {/* Left Column */}
            <div className="xl:col-span-7 flex flex-col gap-gutter-lg">
              {/* Weekly / Period Adherence Card */}
              <article
                data-component-id="card-adherence"
                data-component-type="card"
                data-component-variant="elevated"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
              >
                <div className="flex items-start justify-between gap-gutter-md flex-wrap">
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                      {range === '7' ? 'Weekly adherence' : `${range}-day adherence`}
                    </h2>
                    <p id="adherence-fraction" data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                      {summary.eligible > 0
                        ? `${summary.qualifyingTotal} completed (${summary.completed} full + ${summary.qualifyingMinimumCompleted} minimum) of ${summary.eligible} eligible scheduled commitments`
                        : 'No eligible scheduled commitments completed or resolved yet in this period'}
                    </p>
                  </div>
                  <span id="adherence-pct" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-primary tabular-nums">
                    {summary.adherencePct}%
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div
                    id="adherence-bar"
                    className="h-full bg-light-primary rounded-full transition-all"
                    style={{ width: `${summary.adherencePct}%` }}
                  />
                </div>

                <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                  {summary.formula}
                </p>

                {summary.nonQualifyingMinimumCompleted > 0 && (
                  <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-tertiary">
                    Note: {summary.nonQualifyingMinimumCompleted}{' '}
                    {summary.nonQualifyingMinimumCompleted === 1 ? 'activity was' : 'activities were'} marked Minimum completed on routines without minimum fallback enabled, so{' '}
                    {summary.nonQualifyingMinimumCompleted === 1 ? 'it is' : 'they are'} excluded from qualifying adherence and streak credit.
                  </p>
                )}

                <AdherenceBreakdownChart
                  days={visibleDays}
                  selectedDate={selectedDay?.date}
                  onSelectDate={handleSelectDate}
                />
              </article>

              <ActivityHistoryCard
                visibleDays={visibleDays}
                selectedDay={selectedDay}
                canGoPrev={canGoPrev}
                canGoNext={canGoNext}
                windowLabel={windowLabel}
                onPrevWindow={handlePrevWindow}
                onNextWindow={handleNextWindow}
                onSelectDate={handleSelectDate}
              />

              <GoalOutcomeProgressCard goals={data?.goalProgress || []} />
            </div>

            {/* Right Column */}
            <div className="xl:col-span-5 flex flex-col gap-gutter-lg">
              <StreakCard
                streaks={data?.streaks}
                recentDays={days.slice(-7)}
                selectedDate={selectedDay?.date}
                onSelectDate={handleSelectDate}
              />

              <InsightsCard insights={data?.insights || []} />

              <WeeklyReflectionCard
                reflection={data?.reflection}
                weekStartDate={data?.weekStartDate}
                onSave={handleSaveReflection}
              />
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
