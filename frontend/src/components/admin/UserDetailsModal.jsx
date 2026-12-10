import { useEffect } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';
import { formatUserDate } from '../../utils/dateFormat.js';

function AccountStatusPill({ status }) {
  const styles =
    status === 'Active'
      ? 'bg-light-secondary-container text-light-on-secondary-container'
      : status === 'Suspended'
        ? 'bg-light-error-container text-light-on-error-container'
        : 'bg-light-surface-container text-light-on-surface-variant';
  return (
    <span className={`inline-flex px-gutter-sm py-0.5 rounded-full font-body text-label-sm ${styles}`}>
      {status}
    </span>
  );
}

export function UserDetailsModal({
  open,
  loading = false,
  error = '',
  details = null,
  adminDateFormat = 'MMM D, YYYY',
  adminTimeZone = 'UTC',
  canSuspendUsers = false,
  currentAdminId = null,
  onClose,
  onToggleStatus
}) {
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const canModifyTarget =
    Boolean(details) &&
    canSuspendUsers &&
    details.id !== currentAdminId &&
    details.status !== 'Deleted';

  return (
    <div
      id="user-details-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-details-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={onClose} />
      <article className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="user-details-title" className="font-headline text-headline-md text-light-on-surface">
              Account details
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Operational overview only. Passwords, private goal descriptions, check-in notes, and reflections are excluded.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close user details"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {loading && (
          <p className="font-body text-body-md text-light-on-surface-variant py-gutter-lg">
            Loading account summary...
          </p>
        )}

        {!loading && error && <AlertBanner variant="error">{error}</AlertBanner>}

        {!loading && !error && details && (
          <div className="flex flex-col gap-gutter-lg">
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md bg-light-surface-container-low rounded-lg p-gutter-lg border border-light-outline-variant">
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Account ID</p>
                <p className="font-body text-body-md text-light-on-surface font-medium">#{details.id}</p>
              </div>
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Status &amp; Role</p>
                <div className="flex items-center gap-gutter-sm mt-0.5">
                  <AccountStatusPill status={details.status} />
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    {details.role}
                  </span>
                </div>
              </div>
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Display Name</p>
                <p className="font-body text-body-md text-light-on-surface">{details.fullName}</p>
              </div>
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Email</p>
                <p className="font-body text-body-md text-light-on-surface">{details.email}</p>
              </div>
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Registered</p>
                <p className="font-body text-body-md text-light-on-surface">
                  {details.createdAt
                    ? formatUserDate(details.createdAt, { dateFormat: adminDateFormat, timeZone: adminTimeZone })
                    : 'Not recorded'}
                </p>
              </div>
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Last Scheduled Activity</p>
                <p className="font-body text-body-md text-light-on-surface">
                  {details.lastActivityDate
                    ? formatUserDate(details.lastActivityDate, { dateFormat: adminDateFormat, timeZone: adminTimeZone })
                    : 'No logged activity'}
                </p>
              </div>
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Onboarding</p>
                <p className="font-body text-body-md text-light-on-surface">
                  {details.onboardingCompleted ? 'Completed' : 'Pending'}
                </p>
              </div>
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">Active Sessions &amp; Open Reports</p>
                <p className="font-body text-body-md text-light-on-surface">
                  {details.activeSessionsCount} active {details.activeSessionsCount === 1 ? 'session' : 'sessions'} · {details.reportsAgainstCount} reports
                </p>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-sm">
              <h3 className="font-headline text-title-md text-light-on-surface">
                Goal &amp; routine counts (titles hidden)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Total Goals</p>
                  <p className="font-headline text-headline-md text-light-on-surface">{details.goalsCount}</p>
                </div>
                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Active Goals</p>
                  <p className="font-headline text-headline-md text-light-on-surface">{details.activeGoalsCount ?? 0}</p>
                </div>
                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Paused / Archived</p>
                  <p className="font-headline text-headline-md text-light-on-surface">
                    {(details.pausedGoalsCount ?? 0) + (details.archivedGoalsCount ?? 0)}
                  </p>
                </div>
                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Routines</p>
                  <p className="font-headline text-headline-md text-light-on-surface">{details.routinesCount}</p>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-sm">
              <h3 className="font-headline text-title-md text-light-on-surface">
                Accountability Circle memberships ({details.activeCirclesCount})
              </h3>
              {(!details.circles || details.circles.length === 0) ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Not an active member of any circle.
                </p>
              ) : (
                <ul className="flex flex-col gap-gutter-xs">
                  {details.circles.map((circle) => (
                    <li
                      key={circle.id}
                      className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low"
                    >
                      <span className="font-body text-body-md text-light-on-surface">{circle.name}</span>
                      <span className="font-body text-label-sm text-light-on-surface-variant">
                        {circle.memberRole} · {circle.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        <footer className="flex items-center justify-end gap-gutter-sm border-t border-light-outline-variant pt-gutter-md">
          {canModifyTarget && (
            <Button
              type="button"
              variant={details.status === 'Suspended' ? 'secondary' : 'danger'}
              onClick={() => onToggleStatus(details)}
            >
              {details.status === 'Suspended' ? 'Restore Account' : 'Suspend Account'}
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
