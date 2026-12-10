import { AlertBanner, Button, Card } from '../../design-system/index.js';
import { formatUserDate } from '../../utils/dateFormat.js';

function UserStatusBadge({ status }) {
  const classes =
    status === 'Active'
      ? 'bg-light-secondary-container text-light-on-secondary-container'
      : status === 'Suspended'
        ? 'bg-light-error-container text-light-on-error-container'
        : 'bg-light-surface-container text-light-on-surface-variant';
  return (
    <span className={`inline-flex px-gutter-sm py-0.5 rounded-full font-body text-label-sm ${classes}`}>
      {status}
    </span>
  );
}

export function AdminUsersSection({
  users,
  pagination,
  loading,
  error,
  searchInput,
  statusFilter,
  canSuspendUsers,
  currentAdminId,
  adminDateFormat = 'MMM D, YYYY',
  adminTimeZone = 'UTC',
  onSearchInputChange,
  onStatusFilterChange,
  onSubmitSearch,
  onResetFilters,
  onPageChange,
  onViewDetails,
  onToggleUserStatus
}) {
  return (
    <section aria-label="User management" className="flex flex-col gap-gutter-lg">
      <Card padding="lg" className="flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">User Management</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Search user accounts, inspect safe operational metrics, and enforce account status where authorized.
            </p>
          </div>
          {!canSuspendUsers && (
            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface-variant font-body text-label-sm">
              Read-only status (Super Admin required to suspend/restore)
            </span>
          )}
        </div>

        <form onSubmit={onSubmitSearch} className="grid grid-cols-1 md:grid-cols-4 gap-gutter-sm items-end">
          <div className="md:col-span-2 flex flex-col gap-gutter-xs">
            <label htmlFor="admin-user-search" className="font-body text-label-sm text-light-on-surface">
              Search users
            </label>
            <input
              id="admin-user-search"
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search by display name, email, or ID"
              className="w-full rounded border border-light-outline bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="admin-user-status" className="font-body text-label-sm text-light-on-surface">
              Account status
            </label>
            <select
              id="admin-user-status"
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="w-full rounded border border-light-outline bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <option value="All">All (non-deleted)</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
              <option value="Deleted">Deleted</option>
            </select>
          </div>

          <div className="flex items-center gap-gutter-xs">
            <Button type="submit" variant="primary">
              Search
            </Button>
            <Button type="button" variant="secondary" onClick={onResetFilters}>
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <p className="p-gutter-xl font-body text-body-md text-light-on-surface-variant">
            Loading user accounts...
          </p>
        ) : users.length === 0 ? (
          <div className="p-gutter-xl text-center flex flex-col gap-gutter-xs">
            <p className="font-body text-body-lg text-light-on-surface">No matching user accounts</p>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Adjust your search terms or status filter to view accounts.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant">Account</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Role</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Status</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Circles</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Last Activity</th>
                  <th className="px-gutter-md py-gutter-md font-body text-label-md text-light-on-surface-variant">Registered</th>
                  <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {users.map((u) => {
                  const canToggle = canSuspendUsers && u.id !== currentAdminId && u.status !== 'Deleted';
                  return (
                    <tr key={u.id} className="hover:bg-light-surface-container-low/50">
                      <td className="px-gutter-lg py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface font-medium">
                            {u.fullName} <span className="text-light-on-surface-variant font-normal">#{u.id}</span>
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">{u.email}</span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-label-sm text-light-on-surface">
                        {u.role}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <UserStatusBadge status={u.status} />
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {u.circleCount}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {u.lastActivityDate
                          ? formatUserDate(u.lastActivityDate, { dateFormat: adminDateFormat, timeZone: adminTimeZone })
                          : 'None'}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {u.createdAt
                          ? formatUserDate(u.createdAt, { dateFormat: adminDateFormat, timeZone: adminTimeZone })
                          : '—'}
                      </td>
                      <td className="px-gutter-lg py-gutter-md text-right">
                        <div className="inline-flex items-center gap-gutter-xs">
                          <Button type="button" variant="secondary" onClick={() => onViewDetails(u.id)}>
                            Details
                          </Button>
                          {canToggle && (
                            <Button
                              type="button"
                              variant={u.status === 'Suspended' ? 'secondary' : 'danger'}
                              onClick={() => onToggleUserStatus(u)}
                            >
                              {u.status === 'Suspended' ? 'Restore' : 'Suspend'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.total > 0 && (
          <div className="px-gutter-lg py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </p>
            <div className="flex items-center gap-gutter-xs">
              <Button
                type="button"
                variant="secondary"
                disabled={pagination.page <= 1}
                onClick={() => onPageChange(pagination.page - 1)}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => onPageChange(pagination.page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
