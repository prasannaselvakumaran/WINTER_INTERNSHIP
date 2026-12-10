import { useEffect } from 'react';
import { Button } from '../../design-system/index.js';
import { formatUserDate } from '../../utils/dateFormat.js';

export function CircleDetailsModal({
  open,
  circle = null,
  adminDateFormat = 'MMM D, YYYY',
  adminTimeZone = 'UTC',
  canRestrictCircles = false,
  onClose,
  onToggleCircleStatus
}) {
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !circle) return null;

  const canModify = canRestrictCircles && circle.status !== 'Archived';

  return (
    <div
      id="circle-details-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="circle-details-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={onClose} />
      <article className="relative z-10 w-full max-w-xl bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="circle-details-title" className="font-headline text-headline-md text-light-on-surface">
              {circle.name}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Circle #{circle.id} · Status: {circle.status}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close circle details"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <section className="flex flex-col gap-gutter-md">
          <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs">
            <p className="font-body text-label-sm text-light-on-surface-variant">Shared Objective</p>
            <p className="font-body text-body-md text-light-on-surface">{circle.objective}</p>
          </div>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
              <p className="font-body text-label-sm text-light-on-surface-variant">Active Members</p>
              <p className="font-headline text-headline-md text-light-on-surface">{circle.memberCount}</p>
            </div>
            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
              <p className="font-body text-label-sm text-light-on-surface-variant">Circle Organizers</p>
              <p className="font-headline text-headline-md text-light-on-surface">{circle.moderatorCount ?? 0}</p>
            </div>
            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
              <p className="font-body text-label-sm text-light-on-surface-variant">Pending Reports</p>
              <p className="font-headline text-headline-md text-light-on-surface">{circle.pendingReportsCount}</p>
            </div>
            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
              <p className="font-body text-label-sm text-light-on-surface-variant">Created</p>
              <p className="font-body text-body-md text-light-on-surface">
                {circle.createdAt
                  ? formatUserDate(circle.createdAt, { dateFormat: adminDateFormat, timeZone: adminTimeZone })
                  : 'Not recorded'}
              </p>
            </div>
          </div>

          {circle.challengeTitle && (
            <div className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
              <p className="font-body text-label-sm text-light-on-surface-variant">Active Challenge</p>
              <p className="font-body text-body-md text-light-on-surface font-medium">{circle.challengeTitle}</p>
              {circle.challengeRules && (
                <p className="font-body text-body-sm text-light-on-surface-variant">{circle.challengeRules}</p>
              )}
            </div>
          )}

          <p className="font-body text-body-sm text-light-on-surface-variant">
            Privacy scope: Private member check-in notes, invite codes, and individual unshared goal descriptions are hidden from administrative review.
          </p>
        </section>

        <footer className="flex items-center justify-end gap-gutter-sm border-t border-light-outline-variant pt-gutter-md">
          {canModify && (
            <Button
              type="button"
              variant={circle.status === 'Restricted' ? 'secondary' : 'danger'}
              onClick={() => onToggleCircleStatus(circle)}
            >
              {circle.status === 'Restricted' ? 'Restore Circle' : 'Restrict Circle'}
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </footer>
      </article>
    </div>
  );
}
