import { AlertBanner, Button, Card } from '../../design-system/index.js';
import { formatUserDate } from '../../utils/dateFormat.js';

const TARGET_TYPE_FILTERS = [
  { value: 'All', label: 'All Events' },
  { value: 'user', label: 'Accounts' },
  { value: 'circle', label: 'Circles' },
  { value: 'report', label: 'Moderation' }
];

export function AdminActivitySection({
  logs,
  targetTypeFilter,
  searchInput,
  loading,
  error,
  adminDateFormat = 'MMM D, YYYY',
  adminTimeZone = 'UTC',
  onTargetTypeChange,
  onSearchInputChange,
  onSubmitSearch,
  onResetFilters
}) {
  return (
    <section aria-label="System activity" className="flex flex-col gap-gutter-lg">
      <Card padding="lg" className="flex flex-col gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-light-on-surface">System Activity</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Operational records stored in MySQL admin_audit_logs ordered newest first. Entries reflect logged account, circle, and moderation actions.
          </p>
        </div>

        <form onSubmit={onSubmitSearch} className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm items-end">
          <div className="md:col-span-2 flex flex-col gap-gutter-xs">
            <label htmlFor="admin-activity-search" className="font-body text-label-sm text-light-on-surface">
              Filter audit events
            </label>
            <input
              id="admin-activity-search"
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search by actor, action, target, or audit reason"
              className="w-full rounded border border-light-outline bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            />
          </div>
          <div className="flex items-center gap-gutter-xs">
            <Button type="submit" variant="primary">Search</Button>
            <Button type="button" variant="secondary" onClick={onResetFilters}>Reset</Button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filter activity by category">
          {TARGET_TYPE_FILTERS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onTargetTypeChange(opt.value)}
              aria-pressed={targetTypeFilter === opt.value}
              className={
                targetTypeFilter === opt.value
                  ? 'px-gutter-md py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-md'
                  : 'px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md'
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Card>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <p className="p-gutter-xl font-body text-body-md text-light-on-surface-variant">
            Loading administrative activity...
          </p>
        ) : logs.length === 0 ? (
          <p className="p-gutter-xl font-body text-body-md text-light-on-surface-variant text-center">
            No administrative audit events match the selected filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant">Date</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Administrator</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Action</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Target</th>
                  <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant">Audit Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-light-surface-container-low/50">
                    <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                      {log.createdAt
                        ? formatUserDate(log.createdAt, { dateFormat: adminDateFormat, timeZone: adminTimeZone })
                        : 'Recent'}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col">
                        <span className="font-body text-body-md text-light-on-surface">{log.adminName}</span>
                        <span className="font-body text-label-sm text-light-on-surface-variant">{log.adminRole}</span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      {log.action}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      {log.targetSummary}
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                      {log.reason || '—'}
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
