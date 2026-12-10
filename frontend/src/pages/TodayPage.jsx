import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { todayApi } from '../api/todayApi.js';
import { AppShell } from '../layouts/AppShell.jsx';
import { AlertBanner, Button, StatusBadge } from '../design-system/index.js';
import { CheckInModal } from '../components/today/CheckInModal.jsx';
import { RecoveryView } from '../components/today/RecoveryView.jsx';
import { formatUserDate } from '../utils/dateFormat.js';

function formatDisplayDate(isoDate, dateFormat, timeZone) {
  if (!isoDate) return '';
  return formatUserDate(isoDate, {
    dateFormat: dateFormat || 'MMM D, YYYY',
    timeZone: timeZone || 'UTC',
    includeWeekday: true,
    longMonth: true
  });
}

function getGreeting(hourUtc) {
  const hour = typeof hourUtc === 'number' ? hourUtc : new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function WeekDayTile({ day }) {
  if (day.state === 'completed') {
    return (
      <div className="py-gutter-sm px-gutter-xs min-w-0 rounded border border-light-outline-variant bg-light-success-container/50 flex flex-col items-center gap-gutter-xs">
        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-success-container">
          {day.dayShort}
        </span>
        <span className="material-symbols-outlined text-body-md text-light-success" aria-label="Completed">
          check_circle
        </span>
      </div>
    );
  }

  if (day.state === 'missed') {
    return (
      <div className="py-gutter-sm px-gutter-xs min-w-0 rounded border border-light-outline-variant bg-light-error-container/50 flex flex-col items-center gap-gutter-xs">
        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-error-container">
          {day.dayShort}
        </span>
        <span className="material-symbols-outlined text-body-md text-light-error" aria-label="Missed">
          history
        </span>
      </div>
    );
  }

  if (day.state === 'rescheduled') {
    return (
      <div className="py-gutter-sm px-gutter-xs min-w-0 rounded border border-light-outline-variant bg-light-surface-container-lowest flex flex-col items-center gap-gutter-xs">
        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface">
          {day.dayShort}
        </span>
        <span className="material-symbols-outlined text-body-md text-light-primary" aria-label="Rescheduled activity">
          event_repeat
        </span>
      </div>
    );
  }

  if (day.state === 'partial') {
    return (
      <div className="py-gutter-sm px-gutter-xs min-w-0 rounded border border-light-primary/40 bg-light-secondary-container/30 flex flex-col items-center gap-gutter-xs">
        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface">
          {day.dayShort}
        </span>
        <span className="material-symbols-outlined text-body-md text-light-primary" aria-label="In progress">
          contrast
        </span>
      </div>
    );
  }

  if (day.state === 'today' || day.isToday) {
    return (
      <div className="py-gutter-sm px-gutter-xs min-w-0 rounded border-2 border-light-primary bg-light-secondary-container/40 flex flex-col items-center gap-gutter-xs">
        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-primary">
          {day.dayShort}
        </span>
        <span className="material-symbols-outlined text-body-md text-light-primary" aria-label="Today">
          radio_button_checked
        </span>
      </div>
    );
  }

  if (day.state === 'scheduled') {
    return (
      <div className="py-gutter-sm px-gutter-xs min-w-0 rounded border border-light-outline-variant bg-light-surface-container-lowest flex flex-col items-center gap-gutter-xs">
        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface">
          {day.dayShort}
        </span>
        <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-label="Scheduled">
          event
        </span>
      </div>
    );
  }

  return (
    <div className="py-gutter-sm px-gutter-xs min-w-0 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col items-center gap-gutter-xs">
      <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant">
        {day.dayShort}
      </span>
      <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant truncate max-w-full">
        Rest
      </span>
    </div>
  );
}

export function TodayPage() {
  const { user } = useAuth();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [inRecovery, setInRecovery] = useState(false);
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');

  const [feedback, setFeedback] = useState(null); // { variant: 'success' | 'error', message: string }
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const [modalOccurrence, setModalOccurrence] = useState(null);
  const [modalInitialTab, setModalInitialTab] = useState('complete');
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    document.title = 'Today — GoalSync';
  }, []);

  const fetchDashboard = useCallback(async ({ syncRecovery = false } = {}) => {
    setLoadError('');
    try {
      const data = await todayApi.getDashboard();
      setDashboard(data);
      if (syncRecovery && data?.recovery?.recommended) {
        setInRecovery(true);
      }
    } catch (err) {
      setLoadError(err?.message || "Unable to load today's commitments right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard({ syncRecovery: true });
  }, [fetchDashboard]);

  async function handleQuickCheckIn(occurrence, action) {
    setFeedback(null);
    setActionLoadingId(occurrence.id);
    try {
      const res = await todayApi.submitCheckIn(occurrence.id, { action });
      await fetchDashboard();
      setFeedback({
        variant: 'success',
        message: res?.message || `${occurrence.routineName} updated.`
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err?.message || 'Unable to save check-in. Please try again.'
      });
    } finally {
      setActionLoadingId(null);
    }
  }

  function openCheckInModal(occurrence, tab = 'complete') {
    setModalOccurrence(occurrence);
    setModalInitialTab(tab);
    setModalError('');
  }

  function closeCheckInModal() {
    setModalOccurrence(null);
    setModalError('');
  }

  async function handleModalSave(payload) {
    if (!modalOccurrence) return;
    setModalError('');
    setModalSubmitting(true);
    try {
      const res = await todayApi.submitCheckIn(modalOccurrence.id, payload);
      closeCheckInModal();
      await fetchDashboard();
      setFeedback({
        variant: 'success',
        message: res?.message || 'Check-in saved.'
      });
    } catch (err) {
      setModalError(err?.message || 'Unable to save check-in. Please try again.');
    } finally {
      setModalSubmitting(false);
    }
  }

  async function handleConfirmRecovery(decisions) {
    setRecoveryError('');
    setRecoverySubmitting(true);
    try {
      await todayApi.applyRecovery(decisions);
      await fetchDashboard();
      setInRecovery(false);
      setFeedback({
        variant: 'success',
        message: 'Recovery plan applied. Your past history remains preserved.'
      });
    } catch (err) {
      setRecoveryError(err?.message || 'Unable to apply recovery choices. Please try again.');
    } finally {
      setRecoverySubmitting(false);
    }
  }

  const firstName = (user?.fullName || 'there').trim().split(/\s+/)[0];
  const formattedDate = formatDisplayDate(
    dashboard?.date,
    user?.dateFormat,
    dashboard?.userTimezone || user?.timezone
  );
  const greetingLine = formattedDate
    ? `${getGreeting(dashboard?.currentHourUtc)}, ${firstName} · ${formattedDate}`
    : `${getGreeting()}, ${firstName}`;

  const commitments = dashboard?.commitments || [];
  const summary = dashboard?.summary || {
    total: 0,
    completedTotal: 0,
    remaining: 0,
    missed: 0,
    partiallyCompleted: 0,
    rescheduled: 0,
    skipped: 0
  };
  const streaks = dashboard?.streaks || { current: 0, best: 0 };
  const weekOverview = dashboard?.weekOverview || { rangeLabel: '', days: [] };
  const interventions = dashboard?.interventions || [];

  const toggleRecoveryButton = (
    <button
      id="btn-toggle-recovery"
      type="button"
      onClick={() => {
        setRecoveryError('');
        setInRecovery((prev) => !prev);
      }}
      data-component-id="button-secondary"
      data-component-type="button"
      data-component-variant="secondary"
      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        restart_alt
      </span>
      <span id="recovery-toggle-label" data-design-text-token="label-md">
        {inRecovery ? 'Back to Today' : 'Recovery view'}
      </span>
    </button>
  );

  return (
    <AppShell
      topBadgeIcon="lock"
      topBadgeLabel="Private check-ins"
      topRightContent={toggleRecoveryButton}
    >
      {/* Page Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant">
            {greetingLine}
          </p>
          <h1 data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface">
            Today
          </h1>
        </div>
        <p
          id="today-header-summary"
          data-design-text-token="body-md"
          className="font-body text-body-md text-light-on-surface-variant tabular-nums"
        >
          {summary.total} {summary.total === 1 ? 'commitment' : 'commitments'} tracked ·{' '}
          {summary.remaining} remaining for today
        </p>
      </section>

      {feedback && (
        <AlertBanner id="today-feedback-banner" variant={feedback.variant}>
          {feedback.message}
        </AlertBanner>
      )}

      {loading ? (
        <div
          role="status"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
        >
          Loading today&apos;s commitments…
        </div>
      ) : loadError ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl flex flex-col items-start gap-gutter-md">
          <AlertBanner variant="error" className="w-full">
            {loadError}
          </AlertBanner>
          <Button variant="primary" onClick={() => fetchDashboard()}>
            Retry
          </Button>
        </div>
      ) : inRecovery ? (
        <RecoveryView
          recovery={dashboard?.recovery}
          submitting={recoverySubmitting}
          error={recoveryError}
          onConfirm={handleConfirmRecovery}
        />
      ) : (
        <div id="active-today-view" className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-xl items-start">
          {/* Left Column: Today's Commitments (Action-first) */}
          <section aria-labelledby="commitments-heading" className="xl:col-span-8 flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
              <h2 id="commitments-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                Today&apos;s commitments
              </h2>
              <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                Complete full, log minimum, or adjust without losing history
              </span>
            </div>

            {commitments.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                <span className="material-symbols-outlined text-headline-lg text-light-on-surface-variant" aria-hidden="true">
                  event_available
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                    No commitments scheduled for today
                  </h3>
                  <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant max-w-prose">
                    Enjoy your rest day, or adjust your active schedule in Goals &amp; Routines.
                  </p>
                </div>
                <Link
                  to="/goals-routines"
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
                >
                  Manage Goals &amp; Routines
                </Link>
              </div>
            ) : (
              <div id="commitments-list" className="flex flex-col gap-gutter-md">
                {commitments.map((item) => {
                  const isOpen = item.status === 'Pending' || item.status === 'Upcoming';
                  const isMissed = item.status === 'Missed';
                  const isRescheduled = item.status === 'Rescheduled';
                  const isCompletedState =
                    item.status === 'Completed' || item.status === 'Minimum completed';
                  const busy = actionLoadingId === item.id;

                  const editDefaultTab =
                    item.status === 'Minimum completed'
                      ? 'minimum'
                      : item.status === 'Partially completed'
                        ? 'partial'
                        : item.status === 'Skipped'
                          ? 'skip'
                          : 'complete';

                  return (
                    <article
                      key={item.id}
                      data-component-id="card-elevated"
                      data-component-type="card"
                      data-component-variant="elevated"
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                    >
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        <div className="flex items-center gap-gutter-sm flex-wrap">
                          <StatusBadge status={item.status} />
                          <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {item.scheduledTime} · {item.expectedMinutes} min
                          </span>
                        </div>
                        <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                          {item.routineName}
                        </h3>
                        <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                          {item.actualDetail
                            ? `${item.goalTitle} · ${item.actualDetail}`
                            : `${item.goalTitle} · Min: ${item.minimumEffort}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
                        {isOpen && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleQuickCheckIn(item, 'complete')}
                              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change disabled:opacity-60"
                            >
                              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                check
                              </span>
                              <span data-design-text-token="label-md">Complete</span>
                            </button>
                            {item.minimumAllowed !== false && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickCheckIn(item, 'minimum')}
                                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change disabled:opacity-60"
                              >
                                <span data-design-text-token="label-md">Minimum</span>
                              </button>
                            )}
                          </>
                        )}

                        {isMissed && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openCheckInModal(item, 'reschedule')}
                            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
                          >
                            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                              event_repeat
                            </span>
                            <span data-design-text-token="label-md">Reschedule</span>
                          </button>
                        )}

                        {!isRescheduled && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              openCheckInModal(
                                item,
                                isMissed ? 'reschedule' : isOpen ? 'complete' : editDefaultTab
                              )
                            }
                            className={
                              isCompletedState
                                ? 'inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change'
                                : 'inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-primary bg-light-secondary-container text-light-on-secondary-container font-body text-label-md hover:bg-light-secondary-container/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change'
                            }
                          >
                            {isCompletedState ? (
                              <span data-design-text-token="label-md">Edit</span>
                            ) : (
                              <>
                                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                  fact_check
                                </span>
                                <span data-design-text-token="label-md">Check in</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Column: Streak, Summary, Accountability Check-ins & This Week */}
          <aside className="xl:col-span-4 flex flex-col gap-gutter-lg">
            {/* Current Streak Indicator */}
            <section
              aria-labelledby="streak-heading"
              data-component-id="card-streak"
              data-component-type="card"
              data-component-variant="elevated"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 id="streak-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                  Current streak
                </h2>
                <span
                  className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded font-body text-label-sm ${
                    streaks.current > 0
                      ? 'bg-light-success-container text-light-on-success-container'
                      : 'bg-light-surface-container text-light-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                    local_fire_department
                  </span>
                  <span data-design-text-token="label-sm">{streaks.current > 0 ? 'Active' : 'Ready'}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm">
                <span id="streak-days-count" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface tabular-nums whitespace-nowrap">
                  {streaks.current} scheduled {streaks.current === 1 ? 'day' : 'days'}
                </span>
                <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant tabular-nums whitespace-nowrap shrink-0">
                  Best: {streaks.best}
                </span>
              </div>
              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Rest days and paused routines do not break your streak. Completing a minimum version keeps momentum alive.
              </p>
            </section>

            {/* Accountability Summary */}
            <section
              aria-labelledby="summary-heading"
              data-component-id="card-summary"
              data-component-type="card"
              data-component-variant="elevated"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
            >
              <h2 id="summary-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                Accountability summary
              </h2>
              <div className="grid grid-cols-3 gap-gutter-sm">
                <div className="p-gutter-md rounded-lg bg-light-success-container/60 flex flex-col gap-gutter-xs min-w-0">
                  <span id="stat-completed" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-success-container tabular-nums">
                    {summary.completedTotal}
                  </span>
                  <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-success-container truncate">
                    Completed
                  </span>
                </div>
                <div className="p-gutter-md rounded-lg bg-light-surface-container-low flex flex-col gap-gutter-xs min-w-0">
                  <span id="stat-pending" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface tabular-nums">
                    {summary.remaining}
                  </span>
                  <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant truncate">
                    Remaining
                  </span>
                </div>
                <div className="p-gutter-md rounded-lg bg-light-error-container/60 flex flex-col gap-gutter-xs min-w-0">
                  <span id="stat-unresolved" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-error-container tabular-nums">
                    {summary.missed}
                  </span>
                  <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-error-container truncate">
                    Missed
                  </span>
                </div>
              </div>
              <p id="stat-moved-note" data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                {summary.partiallyCompleted} partially completed, {summary.rescheduled} rescheduled, and{' '}
                {summary.skipped} skipped today. Past records remain preserved.
              </p>
            </section>

            {/* Supportive Accountability Check-ins */}
            <section
              aria-labelledby="interventions-heading"
              data-component-id="card-interventions"
              data-component-type="card"
              data-component-variant="elevated"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
            >
              <h2 id="interventions-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                Accountability check-ins
              </h2>
              <div id="interventions-list" className="flex flex-col gap-gutter-sm">
                {interventions.length === 0 ? (
                  <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs">
                    <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                      Steady check-in plan
                    </span>
                    <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                      Log full completions when energy allows, or use your minimum version to keep momentum steady.
                    </span>
                  </div>
                ) : (
                  interventions.map((item, idx) => {
                    if (item.type === 'missed_earlier') {
                      const targetOcc = commitments.find((c) => c.id === item.occurrenceId);
                      return (
                        <div
                          key={`${item.type}-${idx}`}
                          className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs"
                        >
                          <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                            {item.title}
                          </span>
                          <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                            {item.description}
                          </span>
                          {targetOcc && (
                            <div className="flex items-center gap-gutter-xs mt-gutter-xs flex-wrap">
                              {targetOcc.minimumAllowed !== false && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickCheckIn(targetOcc, 'minimum')}
                                  className="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm"
                                >
                                  Log minimum
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCheckInModal(targetOcc, 'reschedule')}
                                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-sm hover:bg-light-surface-container"
                              >
                                Reschedule
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (item.type === 'repeatedly_postponed') {
                      return (
                        <div
                          key={`${item.type}-${idx}`}
                          className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs"
                        >
                          <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                            {item.title}
                          </span>
                          <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                            {item.description}
                          </span>
                          <Link
                            to="/goals-routines"
                            className="font-body text-label-sm text-light-primary hover:underline self-start mt-gutter-xs"
                          >
                            Adjust routine schedule
                          </Link>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={`${item.type}-${idx}`}
                        className="p-gutter-md rounded-lg bg-light-success-container/40 border border-light-outline-variant flex flex-col gap-gutter-xs"
                      >
                        <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                          {item.title}
                        </span>
                        <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                          {item.description}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Compact Weekly Overview */}
            <section
              aria-labelledby="weekly-heading"
              data-component-id="card-summary"
              data-component-type="card"
              data-component-variant="elevated"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 id="weekly-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                  This week
                </h2>
                <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant">
                  {weekOverview.rangeLabel}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-gutter-xs text-center">
                {weekOverview.days.map((day) => (
                  <WeekDayTile key={day.date} day={day} />
                ))}
              </div>

              <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                Rest days are protected and never counted as missed.
              </p>
            </section>
          </aside>
        </div>
      )}

      <CheckInModal
        occurrence={modalOccurrence}
        initialTab={modalInitialTab}
        rescheduleSlots={dashboard?.rescheduleSlots || []}
        submitting={modalSubmitting}
        serverError={modalError}
        onClose={closeCheckInModal}
        onSave={handleModalSave}
      />
    </AppShell>
  );
}
