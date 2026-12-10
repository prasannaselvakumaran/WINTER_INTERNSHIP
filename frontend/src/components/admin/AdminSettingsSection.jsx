import { Card } from '../../design-system/index.js';

export function AdminSettingsSection({ adminProfile, permissions }) {
  const role = permissions?.role || adminProfile?.role || 'SUPPORT';

  const capabilityRows = [
    {
      capability: 'View system overview, user summaries, circle lists, and audit records',
      allowed: true
    },
    {
      capability: 'Review and resolve/dismiss circle moderation reports',
      allowed: Boolean(permissions?.canModerateReports)
    },
    {
      capability: 'Restrict or restore public accountability circles',
      allowed: Boolean(permissions?.canRestrictCircles)
    },
    {
      capability: 'Suspend or restore other user accounts (revokes active sessions)',
      allowed: Boolean(permissions?.canSuspendUsers)
    },
    {
      capability: 'View private reflections, personal check-in notes, or skipped reasons',
      allowed: false
    }
  ];

  return (
    <section aria-label="Admin settings" className="flex flex-col gap-gutter-lg">
      <Card padding="lg" className="flex flex-col gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-light-on-surface">Admin Settings &amp; RBAC</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Administrative privileges are assigned and verified exclusively by the backend database and Express middleware. Roles cannot be altered from the UI.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">Authenticated Admin</p>
            <p className="font-body text-body-md text-light-on-surface font-medium">
              {adminProfile?.fullName || 'Administrator'}
            </p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">Email</p>
            <p className="font-body text-body-md text-light-on-surface">{adminProfile?.email || '—'}</p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">Assigned Role</p>
            <p className="font-body text-body-md text-light-on-surface font-medium">{role}</p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">Account ID</p>
            <p className="font-body text-body-md text-light-on-surface">#{adminProfile?.id ?? '—'}</p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">Display Timezone</p>
            <p className="font-body text-body-md text-light-on-surface">{adminProfile?.timezone || 'UTC'}</p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">Date Format</p>
            <p className="font-body text-body-md text-light-on-surface">{adminProfile?.dateFormat || 'MMM D, YYYY'}</p>
          </div>
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low">
          <h3 className="font-headline text-title-md text-light-on-surface">Server-Enforced Permissions</h3>
        </div>
        <table className="w-full text-left border-collapse">
          <thead className="border-b border-light-outline-variant">
            <tr>
              <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant">Capability</th>
              <th className="px-gutter-lg py-gutter-md font-body text-label-md text-light-on-surface-variant text-right">Status for {role}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {capabilityRows.map((row) => (
              <tr key={row.capability}>
                <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface">
                  {row.capability}
                </td>
                <td className="px-gutter-lg py-gutter-md text-right">
                  <span
                    className={
                      row.allowed
                        ? 'inline-flex px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm'
                        : 'inline-flex px-gutter-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-sm'
                    }
                  >
                    {row.allowed ? 'Permitted' : 'Restricted'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  );
}
