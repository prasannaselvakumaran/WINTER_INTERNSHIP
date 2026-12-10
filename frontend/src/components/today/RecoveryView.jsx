import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner, Button } from '../../design-system/index.js';

const ADJUST_MINUTES = [10, 15, 20, 30, 45, 60];
const ADJUST_TIMES = ['7:30 AM', '9:00 AM', '12:30 PM', '5:30 PM', '6:30 PM', '8:30 PM', 'Flexible'];

export function RecoveryView({
  recovery,
  submitting = false,
  error = '',
  onConfirm
}) {
  const [decisions, setDecisions] = useState({});

  useEffect(() => {
    const initial = {};
    for (const r of recovery?.routines || []) {
      initial[r.id] = {
        decision: r.status === 'Paused' ? 'pause' : 'resume',
        expectedMinutes: r.expectedMinutes,
        preferredTime: r.preferredTime
      };
    }
    setDecisions(initial);
  }, [recovery?.routines]);

  function setRoutineDecision(routineId, patch) {
    setDecisions((prev) => ({
      ...prev,
      [routineId]: {
        ...prev[routineId],
        ...patch
      }
    }));
  }

  function handleContinue() {
    const payload = (recovery?.routines || []).map((r) => {
      const choice = decisions[r.id] || { decision: 'resume' };
      return {
        routineId: r.id,
        decision: choice.decision,
        ...(choice.decision === 'adjust'
          ? {
              expectedMinutes: Number(choice.expectedMinutes),
              preferredTime: choice.preferredTime
            }
          : {})
      };
    });
    onConfirm(payload);
  }

  const daysText =
    recovery?.daysAway >= 2
      ? `You have been away for ${recovery.daysAway} days. Your earlier history is preserved, and there is no backlog to clear.`
      : 'Your earlier history is preserved, and there is no backlog to clear.';

  return (
    <section id="recovery-view" aria-labelledby="recovery-heading" className="flex flex-col gap-gutter-xl max-w-3xl">
      <article
        data-component-id="card-elevated"
        data-component-type="card"
        data-component-variant="elevated"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl sm:p-gutter-2xl shadow-sm flex flex-col gap-gutter-xl"
      >
        <header className="flex flex-col gap-gutter-sm">
          <div className="inline-flex items-center gap-gutter-sm self-start px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              waving_hand
            </span>
            <span data-design-text-token="label-md" className="font-body text-label-md">
              Welcome back
            </span>
          </div>
          <h2 id="recovery-heading" data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface text-balance">
            Pick up gently from today
          </h2>
          <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
            {daysText} Choose how you want to handle your active commitments going forward.
          </p>
        </header>

        {error && <AlertBanner variant="error">{error}</AlertBanner>}

        <div id="recovery-items" className="flex flex-col gap-gutter-md">
          {(recovery?.routines || []).length === 0 ? (
            <p className="p-gutter-md rounded-lg bg-light-surface-container-low font-body text-body-md text-light-on-surface-variant">
              No active routines to adjust right now. You can create a new routine anytime in Goals &amp; Routines.
            </p>
          ) : (
            (recovery?.routines || []).map((routine) => {
              const current = decisions[routine.id] || {
                decision: 'resume',
                expectedMinutes: routine.expectedMinutes,
                preferredTime: routine.preferredTime
              };

              return (
                <div
                  key={routine.id}
                  className="p-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-md"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <span data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                        {routine.name}
                      </span>
                      <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                        {routine.preferredTime} · {routine.expectedMinutes} min (or {routine.minimumEffort} minimum) · {routine.frequencyLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-gutter-xs flex-wrap" role="group" aria-label={`Recovery action for ${routine.name}`}>
                      {[
                        { key: 'resume', label: 'Resume' },
                        { key: 'adjust', label: 'Adjust' },
                        { key: 'pause', label: 'Pause' }
                      ].map((opt) => {
                        const active = current.decision === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={active ? 'true' : 'false'}
                            disabled={submitting}
                            onClick={() => setRoutineDecision(routine.id, { decision: opt.key })}
                            className={`px-gutter-md py-gutter-xs rounded border font-body text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                              active
                                ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                                : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {current.decision === 'adjust' && (
                    <div className="pt-gutter-sm border-t border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs">
                        <label
                          htmlFor={`rec-time-${routine.id}`}
                          className="font-body text-label-sm text-light-on-surface"
                        >
                          Preferred time
                        </label>
                        <select
                          id={`rec-time-${routine.id}`}
                          value={current.preferredTime}
                          onChange={(e) =>
                            setRoutineDecision(routine.id, { preferredTime: e.target.value })
                          }
                          className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
                        >
                          {ADJUST_TIMES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-gutter-xs">
                        <label
                          htmlFor={`rec-min-${routine.id}`}
                          className="font-body text-label-sm text-light-on-surface"
                        >
                          Expected effort
                        </label>
                        <select
                          id={`rec-min-${routine.id}`}
                          value={current.expectedMinutes}
                          onChange={(e) =>
                            setRoutineDecision(routine.id, {
                              expectedMinutes: Number(e.target.value)
                            })
                          }
                          className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
                        >
                          {ADJUST_MINUTES.map((m) => (
                            <option key={m} value={m}>
                              {m} min
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-md flex-wrap">
          <Link
            to="/goals-routines"
            className="font-body text-label-lg text-light-primary hover:underline rounded px-gutter-xs py-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span data-design-text-token="label-lg">Review active goals &amp; schedule</span>
          </Link>
          <Button
            id="btn-exit-recovery"
            variant="primary"
            loading={submitting}
            loadingText="Updating…"
            onClick={handleContinue}
          >
            <span data-design-text-token="label-lg">Continue to Today</span>
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              arrow_forward
            </span>
          </Button>
        </footer>
      </article>
    </section>
  );
}
