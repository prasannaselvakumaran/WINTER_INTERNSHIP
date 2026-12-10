import { AlertBanner, Button, Card } from '../../design-system/index.js';
import { formatUserDate } from '../../utils/dateFormat.js';

function CircleStatusBadge({ status }) {
  const classes =
    status === 'Active'
      ? 'bg-light-secondary-container text-light-on-secondary-container'
      : status === 'Restricted'
        ? 'bg-light-error-container text-light-on-error-container'
        : 'bg-light-surface-container text-light-on-surface-variant';
  return (
    <span className={`inline-flex px-gutter-sm py-0.5 rounded-full font-body text-label-sm ${classes}`}>
      {status}
    </span>
  );
}

const CIRCLE_STATUS_OPTIONS = ['All', 'Reported', 'Active', 'Restricted', 'Archived'];

export function AdminCirclesSection({
  circles,
  statusFilter,
  searchInput,
  loading,
  error,
  canRestrictCircles,
  onStatusFilterChange,
  onSearchInputChange,
  onSubmitSearch,
  onResetFilters,
  onViewDetails,
  onToggleCircleStatus
}) {
  return (
    <section aria-label="Circle management" className="flex flex-col gap-gutter-lg">
      <Card padding="lg" className="flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">Circle Management</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Inspect public circle status, open reports, and restrict or restore circles without viewing private member notes.
            </p>
          </div>
          {!canRestrictCircles && (
            <span className="inline-flex px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface-variant font-body text-label-sm">
              Read-only status (Moderator or Super Admin required)
            </span>
          )}
        </div>

        <form onSubmit={onSubmitSearch} className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm items-end">
          <div className="md:col-span-2 flex flex-col gap-gutter-xs">
            <label htmlFor="admin-circle-search" className="font-body text-label-sm text-light-on-surface">
              Search circles
            </label>
            <input
              id="admin-circle-search"
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search by circle name, objective, challenge, or ID"
              className="w-full rounded border border-light-outline bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            />
          </div>
          <div className="flex items-center gap-gutter-xs">
            <Button type="submit" variant="primary">Search</Button>
            <Button type="button" variant="secondary" onClick={onResetFilters}>Reset</Button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filter circles by status">
          {CIRCLE_STATUS_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onStatusFilterChange(option)}
              aria-pressed={statusFilter === option}
              className={
                statusFilter === option
                  ? 'px-gutter-md py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-md'
                  : 'px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md'
              }
            >
              {option}
            </button>
          ))}
        </div>
      </Card>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <p className="p-gutter-xl font-body text-body-md text-light-on-surface-variant">
            Loading accountability circles...
          </p>
        ) : circles.length === 0 ? (
          <p className="p-gutter-xl font-body text-body-md text-light-on-surface-variant text-center">
            No circles match the current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant">Circle</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Status</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Members</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Reports</th>
                  <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {circles.map((circle) => (
                  <tr key={circle.id} className="hover:bg-light-surface-container-low/50">
                    <td className="px-gutter-lg py-gutter-md">
                      <div className="flex flex-col">
                        <span className="font-body text-body-md text-light-on-surface font-medium">
                          {circle.name}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant line-clamp-1">
                          {circle.objective}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <CircleStatusBadge status={circle.status} />
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      {circle.memberCount}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                      {circle.reportSummary}
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-right">
                      <div className="inline-flex items-center gap-gutter-xs">
                        <Button type="button" variant="secondary" onClick={() => onViewDetails(circle)}>
                          Details
                        </Button>
                        {canRestrictCircles && circle.status !== 'Archived' && (
                          <Button
                            type="button"
                            variant={circle.status === 'Restricted' ? 'secondary' : 'danger'}
                            onClick={() => onToggleCircleStatus(circle)}
                          >
                            {circle.status === 'Restricted' ? 'Restore' : 'Restrict'}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </section>
  );
}

export function AdminChallengesSection({
  challenges = [],
  adminDateFormat = 'MMM D, YYYY',
  adminTimeZone = 'UTC'
}) {
  return (
    <section aria-label="Circle challenges" className="flex flex-col gap-gutter-lg">
      <Card padding="lg">
        <h2 className="font-headline text-headline-md text-light-on-surface">Circle Challenges</h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Public challenges configured across active and restricted circles.
        </p>
      </Card>

      {challenges.length === 0 ? (
        <Card padding="lg">
          <p className="font-body text-body-md text-light-on-surface-variant">
            No circle challenges are currently defined.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {challenges.map((ch) => (
            <Card key={ch.circleId} padding="lg" className="flex flex-col gap-gutter-sm">
              <div className="flex items-start justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">{ch.challengeTitle}</h3>
                <CircleStatusBadge status={ch.status} />
              </div>
              <p className="font-body text-label-md text-light-on-surface-variant">
                Circle: {ch.circleName}
              </p>
              {ch.challengeRules && (
                <p className="font-body text-body-md text-light-on-surface">{ch.challengeRules}</p>
              )}
              {(ch.startDate || ch.endDate) && (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Window:{' '}
                  {ch.startDate ? formatUserDate(ch.startDate, { dateFormat: adminDateFormat, timeZone: adminTimeZone }) : 'Open'}
                  {' – '}
                  {ch.endDate ? formatUserDate(ch.endDate, { dateFormat: adminDateFormat, timeZone: adminTimeZone }) : 'Ongoing'}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
