import { AlertBanner, Button, Card } from '../../design-system/index.js';
import { formatUserDate } from '../../utils/dateFormat.js';

function ReportStatusBadge({ status }) {
  const classes =
    status === 'Pending'
      ? 'bg-light-error-container text-light-on-error-container'
      : status === 'Resolved'
        ? 'bg-light-secondary-container text-light-on-secondary-container'
        : 'bg-light-surface-container text-light-on-surface-variant';
  return (
    <span className={`inline-flex px-gutter-sm py-0.5 rounded-full font-body text-label-sm ${classes}`}>
      {status}
    </span>
  );
}

const REPORT_FILTERS = ['All', 'Pending', 'Resolved', 'Dismissed'];

export function AdminModerationSection({
  reports,
  statusFilter,
  loading,
  error,
  canModerateReports,
  adminDateFormat = 'MMM D, YYYY',
  adminTimeZone = 'UTC',
  onStatusFilterChange,
  onStartDecision
}) {
  return (
    <section aria-label="Reports and moderation" className="flex flex-col gap-gutter-lg">
      <Card padding="lg" className="flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Reports &amp; Moderation
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Review member safety reports in accountability circles without exposing private reflections or personal check-in notes.
            </p>
          </div>
          {!canModerateReports && (
            <span className="inline-flex px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface-variant font-body text-label-sm">
              Read-only queue (Moderator or Super Admin required)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filter reports by status">
          {REPORT_FILTERS.map((statusOption) => (
            <button
              key={statusOption}
              type="button"
              onClick={() => onStatusFilterChange(statusOption)}
              aria-pressed={statusFilter === statusOption}
              className={
                statusFilter === statusOption
                  ? 'px-gutter-md py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-md'
                  : 'px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md'
              }
            >
              {statusOption}
            </button>
          ))}
        </div>
      </Card>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <Card padding="lg">
          <p className="font-body text-body-md text-light-on-surface-variant">Loading moderation reports...</p>
        </Card>
      ) : reports.length === 0 ? (
        <Card padding="lg">
          <p className="font-body text-body-md text-light-on-surface-variant">
            No moderation reports found for the selected filter.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {reports.map((report) => (
            <Card key={report.id} padding="lg" className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-start justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <span className="font-headline text-title-md text-light-on-surface">
                      Report #{report.id} · {report.circleName}
                    </span>
                    <ReportStatusBadge status={report.status} />
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Reason: <strong className="text-light-on-surface">{report.reason}</strong> · Reported by {report.reporterName}
                    {report.reportedUserName ? ` · Member: ${report.reportedUserName}` : ''}
                    {report.createdAt
                      ? ` · ${formatUserDate(report.createdAt, { dateFormat: adminDateFormat, timeZone: adminTimeZone })}`
                      : ''}
                  </p>
                </div>

                {report.status === 'Pending' && canModerateReports && (
                  <div className="flex items-center gap-gutter-xs">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => onStartDecision(report, 'resolve')}
                    >
                      Resolve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => onStartDecision(report, 'dismiss')}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
              </div>

              {report.details && (
                <p className="font-body text-body-md text-light-on-surface bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                  {report.details}
                </p>
              )}

              {report.status !== 'Pending' && (
                <div className="text-body-sm font-body text-light-on-surface-variant border-t border-light-outline-variant pt-gutter-sm">
                  Reviewed by {report.reviewedByName || 'Administrator'}
                  {report.reviewedAt
                    ? ` on ${formatUserDate(report.reviewedAt, { dateFormat: adminDateFormat, timeZone: adminTimeZone })}`
                    : ''}
                  {report.moderationNote ? ` — "${report.moderationNote}"` : ''}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
