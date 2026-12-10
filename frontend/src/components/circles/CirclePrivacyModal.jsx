import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

export function CirclePrivacyModal({
  open,
  circle = null,
  userRoutines = [],
  submitting = false,
  serverError = '',
  onClose,
  onSave
}) {
  const [shareRoutineStatus, setShareRoutineStatus] = useState(false);
  const [shareGoalTitle, setShareGoalTitle] = useState(false);
  const [linkedRoutineIds, setLinkedRoutineIds] = useState([]);

  useEffect(() => {
    if (!open || !circle) return;
    const vp = circle.viewerPrivacy || {};
    setShareRoutineStatus(Boolean(vp.shareRoutineStatus));
    setShareGoalTitle(Boolean(vp.shareGoalTitle));
    setLinkedRoutineIds(Array.isArray(vp.linkedRoutineIds) ? vp.linkedRoutineIds.map(Number) : []);
  }, [open, circle]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open || !circle) return null;

  function toggleRoutine(routineId) {
    setLinkedRoutineIds((prev) =>
      prev.includes(routineId) ? prev.filter((id) => id !== routineId) : [...prev, routineId]
    );
  }

  function handleSubmit(e) {
    e.preventDefault();
    onSave({
      shareRoutineStatus,
      shareGoalTitle,
      linkedRoutineIds: shareRoutineStatus ? linkedRoutineIds : []
    });
  }

  return (
    <div
      id="privacy-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={() => !submitting && onClose()} />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg max-h-[90vh] overflow-y-auto">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 id="privacy-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            Circle privacy controls
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close privacy dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {serverError && <AlertBanner variant="error">{serverError}</AlertBanner>}

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <label className="flex items-start gap-gutter-md p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low cursor-pointer">
            <input
              id="priv-share-status"
              type="checkbox"
              checked={shareRoutineStatus}
              onChange={(e) => setShareRoutineStatus(e.target.checked)}
              className="mt-1 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface">
                Share completion status for linked routines
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Members see only permitted status updates for routines you explicitly select below.
              </span>
            </div>
          </label>

          {shareRoutineStatus && (
            <div className="flex flex-col gap-gutter-xs p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
              <span className="font-body text-label-md text-light-on-surface">
                Choose routines to share with &ldquo;{circle.name}&rdquo;
              </span>
              {userRoutines.length === 0 ? (
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  You have no active routines yet. Only explicitly selected routines are shared.
                </span>
              ) : (
                <div className="flex flex-col gap-gutter-xs max-h-40 overflow-y-auto pt-gutter-xs">
                  {userRoutines.map((r) => (
                    <label
                      key={r.id}
                      className="flex items-center gap-gutter-sm font-body text-body-sm text-light-on-surface cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={linkedRoutineIds.includes(r.id)}
                        onChange={() => toggleRoutine(r.id)}
                        className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                      />
                      <span>
                        {r.name} ({r.weeklyTarget}x/wk)
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <label className="flex items-start gap-gutter-md p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low cursor-pointer">
            <input
              id="priv-share-goal"
              type="checkbox"
              disabled={!shareRoutineStatus}
              checked={shareRoutineStatus && shareGoalTitle}
              onChange={(e) => setShareGoalTitle(e.target.checked)}
              className="mt-1 rounded border-light-outline-variant text-light-primary focus:ring-light-primary disabled:opacity-50"
            />
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface">
                Show goal title alongside routine check-ins
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Off by default; only shares the routine name unless you enable this.
              </span>
            </div>
          </label>

          <div className="p-gutter-md rounded bg-light-surface-container text-light-on-surface-variant font-body text-body-sm">
            Private reflection notes, personal notes, skipped-activity reasons, and unrelated personal goals are never exposed to circle members.
          </div>

          <footer className="flex items-center justify-end gap-gutter-sm">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting} loadingText="Saving…">
              Save preferences
            </Button>
          </footer>
        </form>
      </article>
    </div>
  );
}
