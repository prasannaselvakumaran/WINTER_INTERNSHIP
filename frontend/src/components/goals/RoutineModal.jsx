import { useEffect, useRef, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const EFFORT_OPTIONS = [15, 20, 30, 45, 60];

export function RoutineModal({
  open,
  routine = null,
  goals = [],
  defaultGoalId = null,
  submitting = false,
  serverError = '',
  onClose,
  onSave
}) {
  const [goalId, setGoalId] = useState('');
  const [name, setName] = useState('');
  const [scheduleType, setScheduleType] = useState('fixed');
  const [scheduledDays, setScheduledDays] = useState(['Mon', 'Wed', 'Fri']);
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [preferredTime, setPreferredTime] = useState('7:30 AM');
  const [expectedMinutes, setExpectedMinutes] = useState(20);
  const [minimumEffort, setMinimumEffort] = useState('');
  const [validationError, setValidationError] = useState('');

  const nameRef = useRef(null);

  const eligibleGoals = goals.filter((g) => g.status !== 'Archived');

  useEffect(() => {
    if (!open) return;
    const initialGoalId = routine?.goalId ?? defaultGoalId ?? eligibleGoals[0]?.id ?? '';
    setGoalId(String(initialGoalId));
    setName(routine ? routine.name : '');
    setScheduleType(routine ? routine.scheduleType : 'fixed');
    setScheduledDays(
      routine
        ? routine.scheduleType === 'fixed' && routine.scheduledDays?.length
          ? routine.scheduledDays
          : ['Mon', 'Wed', 'Fri']
        : ['Mon', 'Wed', 'Fri']
    );
    setWeeklyTarget(routine ? routine.weeklyTarget : 3);
    setPreferredTime(routine ? routine.preferredTime : '7:30 AM');
    setExpectedMinutes(routine ? routine.expectedMinutes : 20);
    setMinimumEffort(routine ? routine.minimumEffort : '');
    setValidationError('');
    window.requestAnimationFrame(() => nameRef.current?.focus());
  }, [open, routine, defaultGoalId]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const orderedDays = WEEKDAYS.filter((d) => scheduledDays.includes(d));
  const sessionCount = scheduleType === 'fixed' ? orderedDays.length : Number(weeklyTarget || 3);
  const totalWeeklyMinutes = sessionCount * Number(expectedMinutes || 20);

  function toggleDay(day) {
    setScheduledDays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : WEEKDAYS.filter((d) => prev.includes(d) || d === day)
    );
    if (validationError) setValidationError('');
  }

  function handleSubmit(e) {
    e.preventDefault();
    setValidationError('');

    if (!goalId) {
      setValidationError('Select an associated goal.');
      return;
    }
    if (!name.trim()) {
      setValidationError('Enter a routine name.');
      nameRef.current?.focus();
      return;
    }
    if (scheduleType === 'fixed' && orderedDays.length === 0) {
      setValidationError('Select at least one weekday for a fixed schedule.');
      return;
    }
    if (!preferredTime.trim()) {
      setValidationError('Enter a preferred time (e.g. 7:30 AM or Flexible).');
      return;
    }
    if (!minimumEffort.trim()) {
      setValidationError('Enter a minimum acceptable effort fallback.');
      return;
    }

    onSave({
      goalId: Number(goalId),
      name: name.trim(),
      scheduleType,
      scheduledDays: scheduleType === 'fixed' ? orderedDays : [],
      weeklyTarget: sessionCount,
      preferredTime: preferredTime.trim(),
      expectedMinutes: Number(expectedMinutes),
      minimumEffort: minimumEffort.trim(),
      reminderSetting: routine?.reminderSetting || '15 min before'
    });
  }

  const activeError = validationError || serverError;

  return (
    <div
      id="routine-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="routine-modal-title"
    >
      <div
        className="modal-backdrop fixed inset-0 bg-light-on-surface/40"
        onClick={() => !submitting && onClose()}
      />
      <article className="relative z-10 w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg max-h-[90vh] overflow-y-auto">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 id="routine-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            {routine ? 'Edit routine' : 'Add routine'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close routine dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {activeError && <AlertBanner variant="error">{activeError}</AlertBanner>}

        <form id="routine-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="rm-goal" className="font-body text-label-md text-light-on-surface">
              <span data-design-text-token="label-md">Associated goal</span>
            </label>
            <select
              id="rm-goal"
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              {eligibleGoals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({g.status})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="rm-name" className="font-body text-label-md text-light-on-surface">
              <span data-design-text-token="label-md">Routine name</span>
            </label>
            <input
              ref={nameRef}
              id="rm-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="e.g., Morning reading session"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
              Schedule type
            </span>
            <div className="grid grid-cols-2 gap-gutter-xs" role="group" aria-label="Schedule type">
              <button
                type="button"
                id="rm-type-fixed"
                aria-pressed={scheduleType === 'fixed' ? 'true' : 'false'}
                onClick={() => {
                  setScheduleType('fixed');
                  setValidationError('');
                }}
                className={`py-gutter-sm px-gutter-md rounded border font-body text-label-md transition-colors duration-state-change ${
                  scheduleType === 'fixed'
                    ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                    : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                Specific weekdays
              </button>
              <button
                type="button"
                id="rm-type-flex"
                aria-pressed={scheduleType === 'flexible' ? 'true' : 'false'}
                onClick={() => {
                  setScheduleType('flexible');
                  setValidationError('');
                }}
                className={`py-gutter-sm px-gutter-md rounded border font-body text-label-md transition-colors duration-state-change ${
                  scheduleType === 'flexible'
                    ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                    : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                Flexible weekly target
              </button>
            </div>
          </div>

          {scheduleType === 'fixed' ? (
            <div id="rm-days-wrap" className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                  Selected days
                </span>
                <span id="rm-auto-freq" data-design-text-token="label-sm" className="font-body text-label-sm text-light-primary tabular-nums">
                  {orderedDays.length === 7 ? 'Daily' : `${orderedDays.length}x / week`} (auto-calculated)
                </span>
              </div>
              <div id="rm-days-group" className="grid grid-cols-7 gap-gutter-xs">
                {WEEKDAYS.map((day) => {
                  const active = scheduledDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active ? 'true' : 'false'}
                      onClick={() => toggleDay(day)}
                      className={`py-gutter-xs rounded border font-body text-label-sm transition-colors duration-state-change ${
                        active
                          ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                          : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div id="rm-flex-wrap" className="flex flex-col gap-gutter-xs">
              <label htmlFor="rm-flex-count" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Weekly target (any days)</span>
              </label>
              <select
                id="rm-flex-count"
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(Number(e.target.value))}
                className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((c) => (
                  <option key={c} value={c}>
                    {c}x / week
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="rm-time" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Preferred time</span>
              </label>
              <input
                id="rm-time"
                type="text"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                placeholder="e.g., 7:30 AM or Flexible"
                className="w-full px-gutter-sm py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="rm-effort" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Expected effort</span>
              </label>
              <select
                id="rm-effort"
                value={expectedMinutes}
                onChange={(e) => setExpectedMinutes(Number(e.target.value))}
                className="w-full px-gutter-sm py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                {EFFORT_OPTIONS.map((mins) => (
                  <option key={mins} value={mins}>
                    {mins} min
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="rm-min" className="font-body text-label-md text-light-on-surface">
              <span data-design-text-token="label-md">Minimum acceptable effort</span>
            </label>
            <input
              id="rm-min"
              type="text"
              value={minimumEffort}
              onChange={(e) => {
                setMinimumEffort(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="e.g., 5 min / 2 pages"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          {/* Commitment Review Box */}
          <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs">
            <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
              Commitment review
            </span>
            <span id="rm-workload-summary" data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              Weekly workload: {sessionCount} {sessionCount === 1 ? 'session' : 'sessions'} ·{' '}
              {totalWeeklyMinutes} min total. Previous activity records remain preserved.
            </span>
          </div>

          <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting} loadingText="Saving…">
              Confirm &amp; save
            </Button>
          </footer>
        </form>
      </article>
    </div>
  );
}
