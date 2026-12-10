import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { goalsRoutinesApi } from '../api/goalsRoutinesApi.js';
import { AppShell } from '../layouts/AppShell.jsx';
import { AlertBanner, Button } from '../design-system/index.js';
import { GoalModal } from '../components/goals/GoalModal.jsx';
import { RoutineModal } from '../components/goals/RoutineModal.jsx';
import { ArchiveGoalModal } from '../components/goals/ArchiveGoalModal.jsx';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FILTERS = ['All', 'Active', 'Paused', 'Archived'];

function getStatusBadgeClass(status) {
  if (status === 'Active') return 'bg-light-success-container text-light-on-success-container';
  if (status === 'Paused') return 'bg-light-secondary-container text-light-on-secondary-container';
  return 'bg-light-surface-container text-light-on-surface-variant';
}

function getHistoryIcon(status) {
  if (status === 'Completed' || status === 'Minimum completed') {
    return { icon: 'check_circle', cls: 'text-light-success' };
  }
  if (status === 'Partially completed') {
    return { icon: 'contrast', cls: 'text-light-primary' };
  }
  if (status === 'Rescheduled') {
    return { icon: 'event_repeat', cls: 'text-light-primary' };
  }
  if (status === 'Missed') {
    return { icon: 'history', cls: 'text-light-error' };
  }
  return { icon: 'info', cls: 'text-light-on-surface-variant' };
}

function formatRoutineFrequency(r) {
  if (r.scheduleType === 'flexible') {
    return `${r.weeklyTarget}x / week (Flexible)`;
  }
  const dayCount = r.scheduledDays?.length || r.weeklyTarget;
  return dayCount === 7 ? 'Daily' : `${dayCount}x / week (${(r.scheduledDays || []).join(', ')})`;
}

export function GoalsRoutinesPage() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [filter, setFilter] = useState('All');
  const [selectedGoalId, setSelectedGoalId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [goalSubmitting, setGoalSubmitting] = useState(false);
  const [goalModalError, setGoalModalError] = useState('');

  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState(null);
  const [routineSubmitting, setRoutineSubmitting] = useState(false);
  const [routineModalError, setRoutineModalError] = useState('');

  const [archiveTargetGoal, setArchiveTargetGoal] = useState(null);
  const [archiveSubmitting, setArchiveSubmitting] = useState(false);
  const [archiveError, setArchiveError] = useState('');

  const [busyActionKey, setBusyActionKey] = useState(null);

  useEffect(() => {
    document.title = 'Goals & Routines — GoalSync';
  }, []);

  const loadWorkspace = useCallback(async (preferredGoalId = null) => {
    setLoadError('');
    try {
      const data = await goalsRoutinesApi.getWorkspace('All');
      const nextGoals = data?.goals || [];
      setGoals(nextGoals);
      setSelectedGoalId((prev) => {
        const candidate = preferredGoalId ?? prev;
        if (candidate && nextGoals.some((g) => g.id === candidate)) {
          return candidate;
        }
        return nextGoals[0]?.id ?? null;
      });
    } catch (err) {
      setLoadError(err?.message || 'Unable to load goals and routines.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const filteredGoals = goals.filter((g) => filter === 'All' || g.status === filter);
  const selectedGoal =
    filteredGoals.find((g) => g.id === selectedGoalId) ||
    filteredGoals[0] ||
    null;

  async function handleSaveGoal(payload) {
    setGoalModalError('');
    setGoalSubmitting(true);
    try {
      let saved;
      if (editingGoal) {
        const res = await goalsRoutinesApi.updateGoal(editingGoal.id, payload);
        saved = res.goal;
        setFeedback({ variant: 'success', message: `Updated goal "${saved.title}".` });
      } else {
        const res = await goalsRoutinesApi.createGoal(payload);
        saved = res.goal;
        setFeedback({ variant: 'success', message: `Created goal "${saved.title}".` });
      }
      setGoalModalOpen(false);
      setEditingGoal(null);
      await loadWorkspace(saved.id);
    } catch (err) {
      setGoalModalError(err?.message || 'Unable to save goal. Please try again.');
    } finally {
      setGoalSubmitting(false);
    }
  }

  async function handleToggleGoalStatus(goal, nextStatus) {
    setFeedback(null);
    setBusyActionKey(`goal-${goal.id}`);
    try {
      await goalsRoutinesApi.updateGoal(goal.id, { status: nextStatus });
      await loadWorkspace(goal.id);
      setFeedback({
        variant: 'success',
        message:
          nextStatus === 'Paused'
            ? `Paused "${goal.title}". Future occurrences stopped while past history remains preserved.`
            : `Activated "${goal.title}".`
      });
    } catch (err) {
      setFeedback({ variant: 'error', message: err?.message || 'Unable to update goal status.' });
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleConfirmArchiveGoal() {
    if (!archiveTargetGoal) return;
    setArchiveError('');
    setArchiveSubmitting(true);
    try {
      await goalsRoutinesApi.updateGoal(archiveTargetGoal.id, { status: 'Archived' });
      const title = archiveTargetGoal.title;
      const archivedId = archiveTargetGoal.id;
      setArchiveTargetGoal(null);
      await loadWorkspace(archivedId);
      setFeedback({
        variant: 'success',
        message: `Archived "${title}". Past activity records remain preserved.`
      });
    } catch (err) {
      setArchiveError(err?.message || 'Unable to archive goal.');
    } finally {
      setArchiveSubmitting(false);
    }
  }

  async function handleSaveRoutine(payload) {
    setRoutineModalError('');
    setRoutineSubmitting(true);
    try {
      if (editingRoutine) {
        await goalsRoutinesApi.updateRoutine(editingRoutine.id, payload);
        setFeedback({
          variant: 'success',
          message: `Updated routine "${payload.name}". Past activity records remain preserved.`
        });
      } else {
        await goalsRoutinesApi.createRoutine(payload);
        setFeedback({
          variant: 'success',
          message: `Added routine "${payload.name}".`
        });
      }
      setRoutineModalOpen(false);
      setEditingRoutine(null);
      await loadWorkspace(payload.goalId);
    } catch (err) {
      setRoutineModalError(err?.message || 'Unable to save routine. Please try again.');
    } finally {
      setRoutineSubmitting(false);
    }
  }

  async function handleRoutineStatusChange(routine, nextStatus) {
    setFeedback(null);
    setBusyActionKey(`routine-${routine.id}`);
    try {
      await goalsRoutinesApi.updateRoutine(routine.id, { status: nextStatus });
      await loadWorkspace(selectedGoal?.id);
      setFeedback({
        variant: 'success',
        message:
          nextStatus === 'Paused'
            ? `Paused "${routine.name}". Future occurrences stopped without deleting history.`
            : nextStatus === 'Archived'
              ? `Archived "${routine.name}". Historical check-ins remain preserved.`
              : `Resumed "${routine.name}".`
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err?.message || 'Unable to update routine status.'
      });
    } finally {
      setBusyActionKey(null);
    }
  }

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

  const activeFlexibleRoutines = (selectedGoal?.routines || []).filter(
    (r) => r.status === 'Active' && r.scheduleType === 'flexible'
  );

  return (
    <AppShell topBadgeIcon="lock" topBadgeLabel="Private check-ins" topRightContent={goToTodayLink}>
      {/* Page Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface">
            Goals &amp; Routines
          </h1>
          <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
            Goals define the outcomes you are working toward. Routines are the recurring actions that move them forward.
          </p>
        </div>

        <button
          id="btn-create-goal"
          type="button"
          onClick={() => {
            setEditingGoal(null);
            setGoalModalError('');
            setGoalModalOpen(true);
          }}
          data-component-id="button-primary"
          data-component-type="button"
          data-component-variant="primary"
          className="self-start sm:self-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change shrink-0"
        >
          <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
            add
          </span>
          <span data-design-text-token="label-lg">Create Goal</span>
        </button>
      </section>

      {feedback && (
        <AlertBanner id="goals-feedback-banner" variant={feedback.variant}>
          {feedback.message}
        </AlertBanner>
      )}

      {loading ? (
        <div
          role="status"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
        >
          Loading goals and routines…
        </div>
      ) : loadError ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl flex flex-col items-start gap-gutter-md">
          <AlertBanner variant="error" className="w-full">
            {loadError}
          </AlertBanner>
          <Button variant="primary" onClick={() => loadWorkspace()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-xl items-start">
          {/* Left Column: Goal Overview List */}
          <section aria-labelledby="goals-list-heading" className="xl:col-span-5 flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
              <h2 id="goals-list-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                Your goals
              </h2>
              <div className="flex items-center gap-gutter-xs" role="group" aria-label="Filter goals by status">
                {FILTERS.map((f) => {
                  const active = filter === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={active ? 'true' : 'false'}
                      onClick={() => setFilter(f)}
                      className={`px-gutter-sm py-gutter-xs rounded font-body text-label-sm transition-colors duration-state-change ${
                        active
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                      }`}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredGoals.length === 0 ? (
              <div
                id="goals-empty-state"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md"
              >
                <span className="material-symbols-outlined text-headline-lg text-light-on-surface-variant" aria-hidden="true">
                  flag
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                    No goals in this view
                  </h3>
                  <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant">
                    Create a focused outcome to start building a repeatable weekly routine.
                  </p>
                </div>
                <button
                  type="button"
                  id="btn-empty-create"
                  onClick={() => {
                    setEditingGoal(null);
                    setGoalModalError('');
                    setGoalModalOpen(true);
                  }}
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    add
                  </span>
                  <span data-design-text-token="label-lg">Create Goal</span>
                </button>
              </div>
            ) : (
              <div id="goals-container" className="flex flex-col gap-gutter-md">
                {filteredGoals.map((g) => {
                  const isSelected = selectedGoal?.id === g.id;
                  const busy = busyActionKey === `goal-${g.id}`;
                  return (
                    <article
                      key={g.id}
                      data-component-id="card-goal-item"
                      data-component-type="card"
                      data-component-variant="elevated"
                      className={
                        isSelected
                          ? 'bg-light-surface-container-lowest border-2 border-light-primary rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md'
                          : 'bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md'
                      }
                    >
                      <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                        <span data-design-text-token="label-sm" className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface-variant font-body text-label-sm">
                          {g.category}
                        </span>
                        <span data-design-text-token="label-sm" className={`px-gutter-sm py-gutter-xs rounded font-body text-label-sm ${getStatusBadgeClass(g.status)}`}>
                          {g.status}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedGoalId(g.id)}
                        className="text-left flex flex-col gap-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
                      >
                        <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                          {g.title}
                        </h3>
                        <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {g.routines.length} {g.routines.length === 1 ? 'routine' : 'routines'} ·{' '}
                          {g.targetDate || 'No target date'}
                        </span>
                      </button>

                      {/* Progress bar */}
                      <div className="flex items-center gap-gutter-sm">
                        <div className="flex-1 h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                          <div
                            className="h-full bg-light-primary rounded-full transition-all"
                            style={{ width: `${g.progress}%` }}
                          />
                        </div>
                        <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                          {g.progress}%
                        </span>
                      </div>

                      {/* Actions row */}
                      <div className="flex items-center gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant flex-wrap">
                        <button
                          type="button"
                          onClick={() => setSelectedGoalId(g.id)}
                          className="px-gutter-sm py-gutter-xs rounded text-light-primary font-body text-label-md hover:bg-light-surface-container-low"
                        >
                          {isSelected ? 'Viewing' : 'View'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditingGoal(g);
                            setGoalModalError('');
                            setGoalModalOpen(true);
                          }}
                          className="px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant font-body text-label-md hover:bg-light-surface-container-low"
                        >
                          Edit
                        </button>

                        {g.status === 'Archived' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleGoalStatus(g, 'Active')}
                            className="px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant font-body text-label-md hover:bg-light-surface-container-low"
                          >
                            Restore
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleToggleGoalStatus(g, g.status === 'Paused' ? 'Active' : 'Paused')
                              }
                              className="px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant font-body text-label-md hover:bg-light-surface-container-low"
                            >
                              {g.status === 'Paused' ? 'Resume' : 'Pause'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setArchiveError('');
                                setArchiveTargetGoal(g);
                              }}
                              className="px-gutter-sm py-gutter-xs rounded text-light-error font-body text-label-md hover:bg-light-error-container/40 ml-auto"
                            >
                              Archive
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Column: Selected Goal Details & Routine Management */}
          <section id="goal-detail-panel" aria-labelledby="detail-goal-title" className="xl:col-span-7 flex flex-col gap-gutter-lg">
            {!selectedGoal ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                Select or create a goal to manage its routines, weekly schedule, and history.
              </div>
            ) : (
              <article
                data-component-id="card-detail"
                data-component-type="card"
                data-component-variant="elevated"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg"
              >
                <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <span id="detail-goal-cat" data-design-text-token="label-sm" className="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
                        {selectedGoal.category}
                      </span>
                      <span id="detail-goal-status" data-design-text-token="label-sm" className={`px-gutter-sm py-gutter-xs rounded font-body text-label-sm ${getStatusBadgeClass(selectedGoal.status)}`}>
                        {selectedGoal.status}
                      </span>
                      <span id="detail-goal-date" data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                        {selectedGoal.targetDate ? `Target: ${selectedGoal.targetDate}` : 'No target date'}
                      </span>
                    </div>
                    <h2 id="detail-goal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
                      {selectedGoal.title}
                    </h2>
                    <p id="detail-goal-desc" data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant text-pretty">
                      {selectedGoal.description || 'No description added yet.'}
                    </p>
                    <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      Adherence: {selectedGoal.adherencePct}% ({selectedGoal.completedCount} of{' '}
                      {selectedGoal.eligibleCount} check-ins) · Active workload:{' '}
                      {selectedGoal.weeklySessions}{' '}
                      {selectedGoal.weeklySessions === 1 ? 'session' : 'sessions'} ·{' '}
                      {selectedGoal.weeklyMinutes} min/wk
                    </p>
                  </div>

                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <button
                      id="btn-edit-selected-goal"
                      type="button"
                      onClick={() => {
                        setEditingGoal(selectedGoal);
                        setGoalModalError('');
                        setGoalModalOpen(true);
                      }}
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low"
                    >
                      <span data-design-text-token="label-md">Edit goal</span>
                    </button>
                  </div>
                </header>

                {/* Associated Routines */}
                <div className="flex flex-col gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                      Associated routines
                    </h3>
                    <button
                      id="btn-add-routine"
                      type="button"
                      disabled={selectedGoal.status === 'Archived'}
                      onClick={() => {
                        setEditingRoutine(null);
                        setRoutineModalError('');
                        setRoutineModalOpen(true);
                      }}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        add
                      </span>
                      <span data-design-text-token="label-md">Add routine</span>
                    </button>
                  </div>

                  <div id="detail-routines-list" className="flex flex-col gap-gutter-sm">
                    {selectedGoal.routines.length === 0 ? (
                      <p className="font-body text-body-md text-light-on-surface-variant p-gutter-md rounded bg-light-surface-container-low">
                        No routines attached yet. Add a recurring routine to start tracking.
                      </p>
                    ) : (
                      selectedGoal.routines.map((r) => {
                        const rBusy = busyActionKey === `routine-${r.id}`;
                        return (
                          <div
                            key={r.id}
                            className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                          >
                            <div className="flex flex-col gap-gutter-xs">
                              <div className="flex items-center gap-gutter-sm flex-wrap">
                                <span data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                                  {r.name}
                                </span>
                                <span data-design-text-token="label-sm" className={`px-gutter-sm py-gutter-xs rounded font-body text-label-sm ${getStatusBadgeClass(r.status)}`}>
                                  {r.status}
                                </span>
                              </div>
                              <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                                {formatRoutineFrequency(r)} · {r.preferredTime} · {r.expectedMinutes} min
                              </span>
                              <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                                Minimum fallback: {r.minimumEffort}
                              </span>
                            </div>

                            <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
                              <button
                                type="button"
                                disabled={rBusy}
                                onClick={() => {
                                  setEditingRoutine(r);
                                  setRoutineModalError('');
                                  setRoutineModalOpen(true);
                                }}
                                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={rBusy || selectedGoal.status === 'Archived'}
                                onClick={() =>
                                  handleRoutineStatusChange(
                                    r,
                                    r.status === 'Paused' || r.status === 'Archived' ? 'Active' : 'Paused'
                                  )
                                }
                                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-body text-label-md hover:bg-light-surface-container disabled:opacity-50"
                              >
                                {r.status === 'Paused'
                                  ? 'Resume'
                                  : r.status === 'Archived'
                                    ? 'Restore'
                                    : 'Pause'}
                              </button>
                              {r.status !== 'Archived' && (
                                <button
                                  type="button"
                                  disabled={rBusy}
                                  onClick={() => handleRoutineStatusChange(r, 'Archived')}
                                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error font-body text-label-md hover:bg-light-error-container/40"
                                >
                                  Archive
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Current Weekly Schedule for This Goal */}
                <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs">
                    <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                      Weekly schedule
                    </h3>
                    <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                      Editing a schedule preserves past check-in records.
                    </span>
                  </div>

                  <div id="detail-schedule-grid" className="grid grid-cols-2 sm:grid-cols-7 gap-gutter-xs">
                    {WEEKDAYS.map((day) => {
                      const activeForDay = selectedGoal.routines.filter(
                        (r) =>
                          r.status === 'Active' &&
                          r.scheduleType === 'fixed' &&
                          (r.scheduledDays || []).includes(day)
                      );
                      const hasActive = activeForDay.length > 0;
                      return (
                        <div
                          key={day}
                          className={`p-gutter-sm rounded border flex flex-col gap-gutter-xs min-w-0 ${
                            hasActive
                              ? 'border-light-primary bg-light-secondary-container/40'
                              : 'border-light-outline-variant bg-light-surface-container-low'
                          }`}
                        >
                          <span
                            data-design-text-token="label-sm"
                            className={`font-body text-label-sm ${
                              hasActive ? 'text-light-primary' : 'text-light-on-surface-variant'
                            }`}
                          >
                            {day}
                          </span>
                          <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface truncate">
                            {hasActive ? activeForDay.map((r) => r.preferredTime).join(', ') : 'Rest'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {activeFlexibleRoutines.length > 0 && (
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Flexible weekly routines:{' '}
                      {activeFlexibleRoutines
                        .map((r) => `${r.name} (${r.weeklyTarget}x / week · ${r.preferredTime})`)
                        .join(', ')}
                    </p>
                  )}
                </div>

                {/* Recent Activity & Progress History */}
                <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
                  <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                    Recent activity &amp; history
                  </h3>
                  {selectedGoal.history.length === 0 ? (
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      No past check-ins recorded for this goal yet.
                    </p>
                  ) : (
                    <ul id="detail-history-list" className="flex flex-col gap-gutter-xs">
                      {selectedGoal.history.map((entry) => {
                        const iconMeta = getHistoryIcon(entry.status);
                        return (
                          <li
                            key={entry.id}
                            className="flex items-center gap-gutter-sm font-body text-body-sm text-light-on-surface-variant py-gutter-xs"
                          >
                            <span
                              className={`material-symbols-outlined text-body-md ${iconMeta.cls} shrink-0`}
                              aria-hidden="true"
                            >
                              {iconMeta.icon}
                            </span>
                            <span>
                              {entry.date} · {entry.routineName} · {entry.status}
                              {entry.detail ? ` (${entry.detail})` : ''}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </article>
            )}
          </section>
        </div>
      )}

      <GoalModal
        open={goalModalOpen}
        goal={editingGoal}
        submitting={goalSubmitting}
        serverError={goalModalError}
        onClose={() => !goalSubmitting && setGoalModalOpen(false)}
        onSave={handleSaveGoal}
      />

      <RoutineModal
        open={routineModalOpen}
        routine={editingRoutine}
        goals={goals}
        defaultGoalId={selectedGoal?.id}
        submitting={routineSubmitting}
        serverError={routineModalError}
        onClose={() => !routineSubmitting && setRoutineModalOpen(false)}
        onSave={handleSaveRoutine}
      />

      <ArchiveGoalModal
        goal={archiveTargetGoal}
        submitting={archiveSubmitting}
        serverError={archiveError}
        onClose={() => !archiveSubmitting && setArchiveTargetGoal(null)}
        onConfirm={handleConfirmArchiveGoal}
      />
    </AppShell>
  );
}
