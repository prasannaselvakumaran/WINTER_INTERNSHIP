import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { OnboardingCard, OnboardingShell } from '../layouts/OnboardingShell.jsx';
import { AlertBanner, Button } from '../design-system/index.js';

const CATEGORIES = ['Learning', 'Career', 'Fitness', 'Personal Development', 'Other'];
const PRIORITIES = ['High', 'Medium', 'Low'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIME_OPTIONS = [
  { value: '7:30 AM', label: '7:30 AM' },
  { value: '9:00 AM', label: '9:00 AM' },
  { value: '12:30 PM', label: '12:30 PM' },
  { value: '5:30 PM', label: '5:30 PM' },
  { value: '6:30 PM', label: '6:30 PM' },
  { value: '8:30 PM', label: '8:30 PM' },
  { value: 'Flexible', label: 'Anytime' }
];
const DURATION_OPTIONS = [15, 20, 30, 45, 60];
const REMINDER_OPTIONS = [
  { value: '15 min before', label: '15 min before' },
  { value: '30 min before', label: '30 min before' },
  { value: 'Morning summary', label: 'Morning summary' },
  { value: 'None', label: 'No reminders' }
];

const STARTER_TEMPLATE = {
  category: 'Personal Development',
  goalTitle: 'Build a consistent morning reading habit',
  goalDescription: 'Read non-fiction and technical books before starting daily work.',
  targetDate: '',
  priority: 'Medium',
  routineName: 'Morning reading session',
  scheduleType: 'fixed',
  scheduledDays: ['Mon', 'Wed', 'Fri'],
  flexibleTarget: 3,
  preferredTime: '7:30 AM',
  expectedMinutes: 20,
  reminderSetting: '15 min before',
  minimumEffort: '5 minutes or 2 pages'
};

export function OnboardingPage() {
  const { user, completeOnboarding } = useAuth();
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState(1);

  // Step 1: Goal state (starts blank without hardcoded user data)
  const [category, setCategory] = useState('Personal Development');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDescription, setGoalDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState('Medium');

  // Step 2: Routine state
  const [routineName, setRoutineName] = useState('');
  const [scheduleType, setScheduleType] = useState('fixed');
  const [scheduledDays, setScheduledDays] = useState(['Mon', 'Wed', 'Fri']);
  const [flexibleTarget, setFlexibleTarget] = useState(3);
  const [preferredTime, setPreferredTime] = useState('7:30 AM');
  const [expectedMinutes, setExpectedMinutes] = useState(20);
  const [reminderSetting, setReminderSetting] = useState('15 min before');
  const [minimumEffort, setMinimumEffort] = useState('');

  // Validation & submission state
  const [goalTitleError, setGoalTitleError] = useState('');
  const [routineNameError, setRoutineNameError] = useState('');
  const [daysError, setDaysError] = useState('');
  const [minimumError, setMinimumError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const goalTitleRef = useRef(null);
  const routineNameRef = useRef(null);
  const minimumRef = useRef(null);

  useEffect(() => {
    document.title = 'Get started — GoalSync';
  }, []);

  if (user?.onboardingCompleted) {
    return <Navigate to="/today" replace />;
  }

  function validateStep1() {
    if (!goalTitle.trim()) {
      setGoalTitleError('Enter a title for your goal.');
      goalTitleRef.current?.focus();
      return false;
    }
    setGoalTitleError('');
    return true;
  }

  function validateStep2() {
    let valid = true;
    let focusTarget = null;

    if (!routineName.trim()) {
      setRoutineNameError('Enter a routine name.');
      focusTarget = focusTarget || routineNameRef.current;
      valid = false;
    } else {
      setRoutineNameError('');
    }

    if (scheduleType === 'fixed' && scheduledDays.length === 0) {
      setDaysError('Select at least one day.');
      valid = false;
    } else {
      setDaysError('');
    }

    if (!minimumEffort.trim()) {
      setMinimumError('Enter a minimum acceptable effort for busy days.');
      focusTarget = focusTarget || minimumRef.current;
      valid = false;
    } else {
      setMinimumError('');
    }

    if (focusTarget) {
      focusTarget.focus();
    }
    return valid;
  }

  function handleStepNavigation(targetStep) {
    if (submitting || targetStep === currentStep) return;
    if (targetStep < currentStep) {
      setSubmitError('');
      setCurrentStep(targetStep);
      return;
    }
    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }
    if (targetStep === 3 && !validateStep2()) {
      setCurrentStep(2);
      return;
    }
    setSubmitError('');
    setCurrentStep(targetStep);
  }

  function handleToggleDay(day) {
    setScheduledDays((prev) => {
      const next = prev.includes(day)
        ? prev.filter((d) => d !== day)
        : WEEKDAYS.filter((d) => prev.includes(d) || d === day);
      if (next.length > 0 && daysError) {
        setDaysError('');
      }
      return next;
    });
  }

  function handleUseDefaults() {
    setCategory(STARTER_TEMPLATE.category);
    setGoalTitle(STARTER_TEMPLATE.goalTitle);
    setGoalDescription(STARTER_TEMPLATE.goalDescription);
    setTargetDate(STARTER_TEMPLATE.targetDate);
    setPriority(STARTER_TEMPLATE.priority);
    setRoutineName(STARTER_TEMPLATE.routineName);
    setScheduleType(STARTER_TEMPLATE.scheduleType);
    setScheduledDays(STARTER_TEMPLATE.scheduledDays);
    setFlexibleTarget(STARTER_TEMPLATE.flexibleTarget);
    setPreferredTime(STARTER_TEMPLATE.preferredTime);
    setExpectedMinutes(STARTER_TEMPLATE.expectedMinutes);
    setReminderSetting(STARTER_TEMPLATE.reminderSetting);
    setMinimumEffort(STARTER_TEMPLATE.minimumEffort);
    setGoalTitleError('');
    setRoutineNameError('');
    setDaysError('');
    setMinimumError('');
    setSubmitError('');
    setCurrentStep(3);
  }

  async function handleConfirmOnboarding() {
    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }
    if (!validateStep2()) {
      setCurrentStep(2);
      return;
    }

    setSubmitError('');
    setSubmitting(true);

    try {
      const orderedDays =
        scheduleType === 'fixed' ? WEEKDAYS.filter((d) => scheduledDays.includes(d)) : [];
      const weeklyTarget =
        scheduleType === 'fixed' ? orderedDays.length : Number(flexibleTarget);

      await completeOnboarding({
        goal: {
          title: goalTitle.trim(),
          description: goalDescription.trim() || null,
          category,
          priority,
          targetDate: targetDate || null
        },
        routine: {
          name: routineName.trim(),
          scheduleType,
          scheduledDays: orderedDays,
          weeklyTarget,
          preferredTime,
          expectedMinutes: Number(expectedMinutes),
          minimumEffort: minimumEffort.trim(),
          reminderSetting
        }
      });

      navigate('/today', { replace: true });
    } catch (err) {
      setSubmitError(err?.message || 'Unable to save your onboarding setup. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const orderedSelectedDays = WEEKDAYS.filter((d) => scheduledDays.includes(d));
  const sessionCount =
    scheduleType === 'fixed' ? orderedSelectedDays.length : Number(flexibleTarget);
  const weeklyMinutes = sessionCount * Number(expectedMinutes);

  const stepsMeta = [
    { num: 1, label: '1. Create a goal' },
    { num: 2, label: '2. Create a routine' },
    { num: 3, label: '3. Review & confirm' }
  ];

  return (
    <OnboardingShell
      currentStep={currentStep}
      onUseDefaults={handleUseDefaults}
      disableActions={submitting}
    >
      {/* 3-Step Progress Indicator */}
      <nav aria-label="Onboarding progress" className="w-full">
        <ol className="grid grid-cols-3 gap-gutter-sm">
          {stepsMeta.map((s) => {
            const isActive = s.num === currentStep;
            const isPast = s.num < currentStep;
            const barClass =
              isActive || isPast ? 'bg-light-primary' : 'bg-light-surface-container-highest';
            const textClass = isActive
              ? 'text-light-primary'
              : isPast
                ? 'text-light-on-surface'
                : 'text-light-on-surface-variant';

            return (
              <li key={s.num}>
                <button
                  type="button"
                  data-step-nav={s.num}
                  disabled={submitting}
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => handleStepNavigation(s.num)}
                  className="w-full flex flex-col gap-gutter-xs text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
                >
                  <div className={`h-1.5 w-full rounded-full transition-colors ${barClass}`} />
                  <span
                    data-design-text-token="label-sm"
                    className={`font-body text-label-sm truncate ${textClass}`}
                  >
                    {s.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Onboarding Card */}
      <OnboardingCard>
        {/* STEP 1: Create a Goal */}
        {currentStep === 1 && (
          <section id="step-1" aria-labelledby="step1-heading" className="flex flex-col gap-gutter-xl">
            <header className="flex flex-col gap-gutter-xs">
              <h1
                id="step1-heading"
                data-design-text-token="headline-lg"
                className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface text-balance"
              >
                Create your first goal
              </h1>
              <p
                data-design-text-token="body-md"
                className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose"
              >
                Name the outcome you want to achieve. Target dates are optional.
              </p>
            </header>

            {/* Category Pills */}
            <div className="flex flex-col gap-gutter-sm">
              <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                Category
              </span>
              <div className="flex flex-wrap gap-gutter-sm" role="radiogroup" aria-label="Goal category">
                {CATEGORIES.map((cat) => {
                  const active = cat === category;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={active ? 'true' : 'false'}
                      onClick={() => setCategory(cat)}
                      className={`px-gutter-md py-gutter-sm rounded-full border font-body text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                        active
                          ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                          : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Goal Title */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="goal-title" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Goal title</span>
              </label>
              <input
                ref={goalTitleRef}
                id="goal-title"
                type="text"
                value={goalTitle}
                onChange={(e) => {
                  setGoalTitle(e.target.value);
                  if (goalTitleError && e.target.value.trim()) setGoalTitleError('');
                }}
                placeholder="e.g., Read 12 books this year, Run a 5K"
                aria-invalid={goalTitleError ? 'true' : undefined}
                aria-describedby={goalTitleError ? 'goal-title-error' : undefined}
                className={`w-full px-gutter-md py-gutter-md rounded border bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:ring-2 focus:outline-none ${
                  goalTitleError
                    ? 'border-light-error focus:border-light-error focus:ring-light-error/20'
                    : 'border-light-outline-variant focus:border-light-primary focus:ring-light-primary/20'
                }`}
              />
              {goalTitleError && (
                <span
                  id="goal-title-error"
                  role="alert"
                  data-design-text-token="body-sm"
                  className="flex items-center gap-gutter-xs font-body text-body-sm text-light-error"
                >
                  <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                    error
                  </span>
                  <span>{goalTitleError}</span>
                </span>
              )}
            </div>

            {/* Optional Description */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="goal-desc" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Description (optional)</span>
              </label>
              <textarea
                id="goal-desc"
                rows={2}
                value={goalDescription}
                onChange={(e) => setGoalDescription(e.target.value)}
                placeholder="Why this matters to you"
                className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </div>

            {/* Optional Target Date & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <label htmlFor="goal-date" className="font-body text-label-md text-light-on-surface">
                    Target date (optional)
                  </label>
                  <button
                    type="button"
                    id="btn-clear-date"
                    onClick={() => setTargetDate('')}
                    className="font-body text-label-sm text-light-primary hover:underline rounded px-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                  >
                    No target date
                  </button>
                </div>
                <input
                  id="goal-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full px-gutter-md py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Priority</span>
                <div className="grid grid-cols-3 gap-gutter-xs" role="radiogroup" aria-label="Goal priority">
                  {PRIORITIES.map((prio) => {
                    const active = prio === priority;
                    return (
                      <button
                        key={prio}
                        type="button"
                        role="radio"
                        aria-checked={active ? 'true' : 'false'}
                        onClick={() => setPriority(prio)}
                        className={`py-gutter-md px-gutter-sm rounded border font-body text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                          active
                            ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                            : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                        }`}
                      >
                        {prio}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end">
              <Button
                type="button"
                variant="primary"
                onClick={() => handleStepNavigation(2)}
              >
                <span>Continue to routine</span>
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </Button>
            </footer>
          </section>
        )}

        {/* STEP 2: Create a Routine */}
        {currentStep === 2 && (
          <section id="step-2" aria-labelledby="step2-heading" className="flex flex-col gap-gutter-xl">
            <header className="flex flex-col gap-gutter-xs">
              <h1
                id="step2-heading"
                data-design-text-token="headline-lg"
                className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface text-balance"
              >
                Create your first routine
              </h1>
              <p
                data-design-text-token="body-md"
                className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose"
              >
                Set a realistic schedule and a minimum acceptable fallback for busy days.
              </p>
            </header>

            {/* Routine Name */}
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="routine-name" className="font-body text-label-md text-light-on-surface">
                Routine name
              </label>
              <input
                ref={routineNameRef}
                id="routine-name"
                type="text"
                value={routineName}
                onChange={(e) => {
                  setRoutineName(e.target.value);
                  if (routineNameError && e.target.value.trim()) setRoutineNameError('');
                }}
                placeholder="e.g., Morning reading session"
                aria-invalid={routineNameError ? 'true' : undefined}
                aria-describedby={routineNameError ? 'routine-name-error' : undefined}
                className={`w-full px-gutter-md py-gutter-md rounded border bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:ring-2 focus:outline-none ${
                  routineNameError
                    ? 'border-light-error focus:border-light-error focus:ring-light-error/20'
                    : 'border-light-outline-variant focus:border-light-primary focus:ring-light-primary/20'
                }`}
              />
              {routineNameError && (
                <span
                  id="routine-name-error"
                  role="alert"
                  className="flex items-center gap-gutter-xs font-body text-body-sm text-light-error"
                >
                  <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                    error
                  </span>
                  <span>{routineNameError}</span>
                </span>
              )}
            </div>

            {/* Schedule Mode: Specific Weekdays vs Flexible Weekly Target */}
            <div className="flex flex-col gap-gutter-sm">
              <span className="font-body text-label-md text-light-on-surface">Schedule type</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  id="mode-fixed"
                  aria-pressed={scheduleType === 'fixed' ? 'true' : 'false'}
                  onClick={() => {
                    setScheduleType('fixed');
                    setDaysError('');
                  }}
                  className={`text-left p-gutter-md rounded-lg flex flex-col gap-gutter-xs transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                    scheduleType === 'fixed'
                      ? 'border-2 border-light-primary bg-light-secondary-container/40'
                      : 'border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="font-body text-label-lg text-light-on-surface">Specific weekdays</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Weekly frequency updates automatically from your selected days.
                  </span>
                </button>

                <button
                  type="button"
                  id="mode-flex"
                  aria-pressed={scheduleType === 'flexible' ? 'true' : 'false'}
                  onClick={() => {
                    setScheduleType('flexible');
                    setDaysError('');
                  }}
                  className={`text-left p-gutter-md rounded-lg flex flex-col gap-gutter-xs transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                    scheduleType === 'flexible'
                      ? 'border-2 border-light-primary bg-light-secondary-container/40'
                      : 'border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="font-body text-label-lg text-light-on-surface">
                    Flexible weekly target
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Commit to a number of sessions per week without fixed days.
                  </span>
                </button>
              </div>
            </div>

            {/* Fixed Weekdays Selector OR Flexible Target Selector */}
            {scheduleType === 'fixed' ? (
              <div id="fixed-days-panel" className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-label-md text-light-on-surface">Scheduled days</span>
                  <span
                    id="auto-freq-label"
                    className="font-body text-label-md text-light-primary tabular-nums"
                  >
                    {orderedSelectedDays.length}{' '}
                    {orderedSelectedDays.length === 1 ? 'session / week' : 'sessions / week'}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-gutter-xs" role="group" aria-label="Scheduled weekdays">
                  {WEEKDAYS.map((day) => {
                    const active = scheduledDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={active ? 'true' : 'false'}
                        onClick={() => handleToggleDay(day)}
                        className={`py-gutter-sm rounded border font-body text-label-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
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
                {daysError && (
                  <span
                    id="days-error"
                    role="alert"
                    className="flex items-center gap-gutter-xs font-body text-body-sm text-light-error"
                  >
                    <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                      error
                    </span>
                    <span>{daysError}</span>
                  </span>
                )}
              </div>
            ) : (
              <div id="flex-target-panel" className="flex flex-col gap-gutter-xs">
                <label htmlFor="flex-target-select" className="font-body text-label-md text-light-on-surface">
                  Weekly session target
                </label>
                <select
                  id="flex-target-select"
                  value={flexibleTarget}
                  onChange={(e) => setFlexibleTarget(Number(e.target.value))}
                  className="w-full px-gutter-md py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                    <option key={count} value={count}>
                      {count} {count === 1 ? 'session' : 'sessions'} per week (any days)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Preferred Time, Expected Effort, Reminder Preference */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="routine-time" className="font-body text-label-md text-light-on-surface">
                  Preferred time
                </label>
                <select
                  id="routine-time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  {TIME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="routine-duration" className="font-body text-label-md text-light-on-surface">
                  Expected effort
                </label>
                <select
                  id="routine-duration"
                  value={expectedMinutes}
                  onChange={(e) => setExpectedMinutes(Number(e.target.value))}
                  className="w-full px-gutter-sm py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  {DURATION_OPTIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      {mins} min
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="routine-reminder" className="font-body text-label-md text-light-on-surface">
                  Reminder
                </label>
                <select
                  id="routine-reminder"
                  value={reminderSetting}
                  onChange={(e) => setReminderSetting(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  {REMINDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Minimum Acceptable Effort + Streak Rule Explanation */}
            <div className="flex flex-col gap-gutter-xs p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
              <label htmlFor="routine-minimum" className="font-body text-label-md text-light-on-surface">
                Minimum acceptable effort
              </label>
              <input
                ref={minimumRef}
                id="routine-minimum"
                type="text"
                value={minimumEffort}
                onChange={(e) => {
                  setMinimumEffort(e.target.value);
                  if (minimumError && e.target.value.trim()) setMinimumError('');
                }}
                placeholder="e.g., 5 minutes or 2 pages"
                aria-invalid={minimumError ? 'true' : undefined}
                aria-describedby={minimumError ? 'routine-minimum-error' : undefined}
                className={`w-full px-gutter-md py-gutter-sm rounded border bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:ring-2 focus:outline-none ${
                  minimumError
                    ? 'border-light-error focus:border-light-error focus:ring-light-error/20'
                    : 'border-light-outline-variant focus:border-light-primary focus:ring-light-primary/20'
                }`}
              />
              {minimumError && (
                <span
                  id="routine-minimum-error"
                  role="alert"
                  className="flex items-center gap-gutter-xs font-body text-body-sm text-light-error"
                >
                  <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                    error
                  </span>
                  <span>{minimumError}</span>
                </span>
              )}
              <span className="font-body text-body-sm text-light-on-surface-variant">
                <strong>Minimum-effort rule:</strong> Completing your minimum acceptable version on busy days counts as a qualifying activity and protects your streak.
              </span>
            </div>

            <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-md">
              <Button type="button" variant="secondary" onClick={() => handleStepNavigation(1)}>
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back</span>
              </Button>
              <Button type="button" variant="primary" onClick={() => handleStepNavigation(3)}>
                <span>Review commitment</span>
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </Button>
            </footer>
          </section>
        )}

        {/* STEP 3: Review and Confirm Commitment */}
        {currentStep === 3 && (
          <section id="step-3" aria-labelledby="step3-heading" className="flex flex-col gap-gutter-xl">
            <header className="flex flex-col gap-gutter-xs">
              <h1
                id="step3-heading"
                data-design-text-token="headline-lg"
                className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface text-balance"
              >
                Review and confirm your commitment
              </h1>
              <p
                data-design-text-token="body-md"
                className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose"
              >
                Confirm your goal, weekly schedule, and minimum-effort fallback. Personal accountability is enabled by default.
              </p>
            </header>

            {submitError && (
              <AlertBanner id="onboarding-submit-error" variant="error">
                {submitError}
              </AlertBanner>
            )}

            {/* Goal Summary */}
            <div className="p-gutter-lg rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <span id="confirm-goal-title" className="font-headline text-title-md text-light-on-surface">
                  {goalTitle.trim()}
                </span>
                <span id="confirm-goal-meta" className="font-body text-body-sm text-light-on-surface-variant">
                  {category} · {priority} priority · {targetDate || 'No target date'}
                </span>
                {goalDescription.trim() && (
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {goalDescription.trim()}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-gutter-sm shrink-0 flex-wrap">
                <Button variant="tertiary" disabled={submitting} onClick={() => handleStepNavigation(1)}>
                  Edit goal
                </Button>
                <span
                  id="confirm-workload-pill"
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md tabular-nums"
                >
                  {scheduleType === 'flexible'
                    ? `${sessionCount} flexible ${sessionCount === 1 ? 'session' : 'sessions'} · ${weeklyMinutes} min/wk`
                    : `${sessionCount} ${sessionCount === 1 ? 'session' : 'sessions'} · ${weeklyMinutes} min/wk`}
                </span>
              </div>
            </div>

            {/* Routine & Schedule Summary */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                <span className="font-body text-label-md text-light-on-surface">
                  Routine &amp; weekly schedule — {routineName.trim()}
                </span>
                <Button variant="tertiary" disabled={submitting} onClick={() => handleStepNavigation(2)}>
                  Edit routine
                </Button>
              </div>

              {scheduleType === 'flexible' ? (
                <div
                  id="confirm-schedule-grid"
                  className="p-gutter-md rounded-lg border border-light-primary bg-light-secondary-container/30 flex items-center justify-between gap-gutter-sm flex-wrap"
                >
                  <span className="font-body text-label-lg text-light-on-surface">{routineName.trim()}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {sessionCount}x per week (any days) · {preferredTime} · {expectedMinutes} min
                  </span>
                </div>
              ) : (
                <div id="confirm-schedule-grid" className="grid grid-cols-1 sm:grid-cols-7 gap-gutter-xs">
                  {WEEKDAYS.map((day) => {
                    const active = orderedSelectedDays.includes(day);
                    return (
                      <div
                        key={day}
                        className={`p-gutter-sm rounded border flex flex-col gap-gutter-xs ${
                          active
                            ? 'border-light-primary bg-light-secondary-container/40'
                            : 'border-light-outline-variant bg-light-surface-container-low'
                        }`}
                      >
                        <span
                          className={`font-body text-label-sm ${
                            active ? 'text-light-primary' : 'text-light-on-surface-variant'
                          }`}
                        >
                          {day}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface">
                          {active ? `${preferredTime} · ${expectedMinutes}m` : 'Rest'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Minimum Effort & Default Accountability Notice */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-title-md text-light-primary shrink-0" aria-hidden="true">
                  shield
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Minimum acceptable effort
                  </span>
                  <span id="confirm-minimum" className="font-body text-body-sm text-light-on-surface-variant">
                    {minimumEffort.trim()} (qualifies for streak)
                  </span>
                </div>
              </div>

              <div className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-title-md text-light-primary shrink-0" aria-hidden="true">
                  person
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Personal accountability (Default)
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Private check-ins. You can optionally add a partner or circle later.
                  </span>
                </div>
              </div>
            </div>

            <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-md">
              <Button
                type="button"
                variant="secondary"
                disabled={submitting}
                onClick={() => handleStepNavigation(2)}
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back</span>
              </Button>
              <Button
                id="btn-finish-onboarding"
                type="button"
                variant="primary"
                loading={submitting}
                loadingText="Saving commitment…"
                onClick={handleConfirmOnboarding}
              >
                <span>Confirm &amp; go to Today</span>
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </Button>
            </footer>
          </section>
        )}
      </OnboardingCard>
    </OnboardingShell>
  );
}
