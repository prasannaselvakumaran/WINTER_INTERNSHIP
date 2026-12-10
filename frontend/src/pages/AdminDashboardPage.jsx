import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../api/adminApi.js';
import { AdminActivitySection } from '../components/admin/AdminActivitySection.jsx';
import { AdminChallengesSection, AdminCirclesSection } from '../components/admin/AdminCirclesSection.jsx';
import { AdminConfirmModal } from '../components/admin/AdminConfirmModal.jsx';
import { AdminModerationSection } from '../components/admin/AdminModerationSection.jsx';
import { AdminSettingsSection } from '../components/admin/AdminSettingsSection.jsx';
import { AdminUsersSection } from '../components/admin/AdminUsersSection.jsx';
import { CircleDetailsModal } from '../components/admin/CircleDetailsModal.jsx';
import { UserDetailsModal } from '../components/admin/UserDetailsModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, Button, Card } from '../design-system/index.js';
import { AdminShell } from '../layouts/AdminShell.jsx';
import { formatUserDate } from '../utils/dateFormat.js';

export function AdminDashboardPage() {
  const { user: authUser } = useAuth();
  const [activeView, setActiveView] = useState('overview');

  useEffect(() => {
    document.title = 'Admin Console — GoalSync';
  }, []);

  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');

  const [usersData, setUsersData] = useState({ users: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  const [usersSearchInput, setUsersSearchInput] = useState('');
  const [usersSearchApplied, setUsersSearchApplied] = useState('');
  const [usersStatusFilter, setUsersStatusFilter] = useState('All');
  const [usersPage, setUsersPage] = useState(1);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');

  const [circlesList, setCirclesList] = useState([]);
  const [circlesSearchInput, setCirclesSearchInput] = useState('');
  const [circlesSearchApplied, setCirclesSearchApplied] = useState('');
  const [circlesStatusFilter, setCirclesStatusFilter] = useState('All');
  const [circlesLoading, setCirclesLoading] = useState(false);
  const [circlesError, setCirclesError] = useState('');

  const [reportsList, setReportsList] = useState([]);
  const [reportsStatusFilter, setReportsStatusFilter] = useState('All');
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState('');

  const [activityLogs, setActivityLogs] = useState([]);
  const [activityTargetType, setActivityTargetType] = useState('All');
  const [activitySearchInput, setActivitySearchInput] = useState('');
  const [activitySearchApplied, setActivitySearchApplied] = useState('');
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');

  const [feedbackBanner, setFeedbackBanner] = useState('');

  const [userDetailsOpen, setUserDetailsOpen] = useState(false);
  const [userDetailsLoading, setUserDetailsLoading] = useState(false);
  const [userDetailsError, setUserDetailsError] = useState('');
  const [userDetails, setUserDetails] = useState(null);

  const [circleDetailsTarget, setCircleDetailsTarget] = useState(null);

  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmExtraChecked, setConfirmExtraChecked] = useState(false);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmServerError, setConfirmServerError] = useState('');

  const permissions = overview?.admin?.permissions || {
    role: authUser?.role,
    canSuspendUsers: authUser?.role === 'SUPER_ADMIN',
    canModerateReports: authUser?.role === 'SUPER_ADMIN' || authUser?.role === 'MODERATOR',
    canRestrictCircles: authUser?.role === 'SUPER_ADMIN' || authUser?.role === 'MODERATOR',
    privateNotesExposed: false
  };

  const adminDateFormat = overview?.admin?.dateFormat || authUser?.dateFormat || 'MMM D, YYYY';
  const adminTimeZone = overview?.admin?.timezone || authUser?.timezone || 'UTC';

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError('');
    try {
      const data = await adminApi.getOverview();
      setOverview(data);
    } catch (err) {
      setOverviewError(err.message || 'Unable to load admin overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async (search = usersSearchApplied, status = usersStatusFilter, page = usersPage) => {
    setUsersLoading(true);
    setUsersError('');
    try {
      const data = await adminApi.getUsers({ search, status, page });
      setUsersData(data);
    } catch (err) {
      setUsersError(err.message || 'Unable to load user accounts.');
    } finally {
      setUsersLoading(false);
    }
  }, [usersSearchApplied, usersStatusFilter, usersPage]);

  const loadCircles = useCallback(async (status = circlesStatusFilter, search = circlesSearchApplied) => {
    setCirclesLoading(true);
    setCirclesError('');
    try {
      const data = await adminApi.getCircles({ status, search });
      setCirclesList(data.circles || []);
    } catch (err) {
      setCirclesError(err.message || 'Unable to load circles.');
    } finally {
      setCirclesLoading(false);
    }
  }, [circlesStatusFilter, circlesSearchApplied]);

  const loadReports = useCallback(async (status = reportsStatusFilter) => {
    setReportsLoading(true);
    setReportsError('');
    try {
      const data = await adminApi.getReports({ status });
      setReportsList(data.reports || []);
    } catch (err) {
      setReportsError(err.message || 'Unable to load moderation reports.');
    } finally {
      setReportsLoading(false);
    }
  }, [reportsStatusFilter]);

  const loadActivity = useCallback(async (targetType = activityTargetType, search = activitySearchApplied) => {
    setActivityLoading(true);
    setActivityError('');
    try {
      const data = await adminApi.getActivity({ targetType, search });
      setActivityLogs(data.logs || []);
    } catch (err) {
      setActivityError(err.message || 'Unable to load administrative activity.');
    } finally {
      setActivityLoading(false);
    }
  }, [activityTargetType, activitySearchApplied]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeView === 'users') {
      loadUsers(usersSearchApplied, usersStatusFilter, usersPage);
    } else if (activeView === 'circles') {
      loadCircles(circlesStatusFilter, circlesSearchApplied);
    } else if (activeView === 'moderation') {
      loadReports(reportsStatusFilter);
    } else if (activeView === 'activity') {
      loadActivity(activityTargetType, activitySearchApplied);
    }
  }, [
    activeView,
    usersSearchApplied,
    usersStatusFilter,
    usersPage,
    circlesStatusFilter,
    circlesSearchApplied,
    reportsStatusFilter,
    activityTargetType,
    activitySearchApplied,
    loadUsers,
    loadCircles,
    loadReports,
    loadActivity
  ]);

  async function handleOpenUserDetails(userId) {
    setUserDetailsOpen(true);
    setUserDetailsLoading(true);
    setUserDetailsError('');
    setUserDetails(null);
    try {
      const data = await adminApi.getUserDetails(userId);
      setUserDetails(data.user);
    } catch (err) {
      setUserDetailsError(err.message || 'Unable to load account details.');
    } finally {
      setUserDetailsLoading(false);
    }
  }

  function openToggleUserConfirm(targetUser) {
    const nextStatus = targetUser.status === 'Suspended' ? 'Active' : 'Suspended';
    setConfirmExtraChecked(false);
    setConfirmServerError('');
    setConfirmAction({
      kind: 'userStatus',
      targetUser,
      nextStatus,
      title: nextStatus === 'Suspended' ? 'Suspend user account' : 'Restore user account',
      targetLabel: `${targetUser.fullName} (${targetUser.email})`,
      description:
        nextStatus === 'Suspended'
          ? 'Suspending this account revokes active sessions and prevents login until restored.'
          : 'Restoring this account allows the user to sign in again.',
      confirmLabel: nextStatus === 'Suspended' ? 'Suspend & log' : 'Restore & log',
      confirmTone: nextStatus === 'Suspended' ? 'danger' : 'primary'
    });
  }

  function openToggleCircleConfirm(circle) {
    const nextStatus = circle.status === 'Restricted' ? 'Active' : 'Restricted';
    setConfirmExtraChecked(false);
    setConfirmServerError('');
    setConfirmAction({
      kind: 'circleStatus',
      circle,
      nextStatus,
      title: nextStatus === 'Restricted' ? 'Restrict circle' : 'Restore circle',
      targetLabel: circle.name,
      description:
        nextStatus === 'Restricted'
          ? 'Restricting hides this circle from regular user access while preserving member records for audit review.'
          : 'Restoring re-enables active access for current circle members.',
      confirmLabel: nextStatus === 'Restricted' ? 'Restrict & log' : 'Restore & log',
      confirmTone: nextStatus === 'Restricted' ? 'danger' : 'primary'
    });
  }

  function openReportDecisionConfirm(report, decision) {
    setConfirmExtraChecked(false);
    setConfirmServerError('');
    setConfirmAction({
      kind: 'reportDecision',
      report,
      decision,
      title: decision === 'resolve' ? 'Resolve moderation report' : 'Dismiss moderation report',
      targetLabel: `Report #${report.id} · ${report.circleName}`,
      description:
        decision === 'resolve'
          ? 'Record the resolution decision and rationale in the audit log.'
          : 'Dismiss this report and document why no action was taken.',
      confirmLabel: decision === 'resolve' ? 'Resolve & log' : 'Dismiss & log',
      confirmTone: decision === 'resolve' ? 'danger' : 'primary',
      extraCheckboxLabel: decision === 'resolve' ? 'Also restrict this circle from normal access' : ''
    });
  }

  async function handleConfirmSubmit({ reason, extraChecked }) {
    if (!confirmAction) return;
    setConfirmSubmitting(true);
    setConfirmServerError('');
    try {
      let response;
      if (confirmAction.kind === 'userStatus') {
        response = await adminApi.updateUserStatus(confirmAction.targetUser.id, {
          status: confirmAction.nextStatus,
          reason
        });
        if (userDetailsOpen && userDetails?.id === confirmAction.targetUser.id) {
          await handleOpenUserDetails(confirmAction.targetUser.id);
        }
        await loadUsers(usersSearchApplied, usersStatusFilter, usersPage);
      } else if (confirmAction.kind === 'circleStatus') {
        response = await adminApi.updateCircleStatus(confirmAction.circle.id, {
          status: confirmAction.nextStatus,
          reason
        });
        setCircleDetailsTarget(null);
        await loadCircles(circlesStatusFilter, circlesSearchApplied);
      } else if (confirmAction.kind === 'reportDecision') {
        response = await adminApi.decideReport(confirmAction.report.id, {
          decision: confirmAction.decision,
          reason,
          restrictCircle: extraChecked
        });
        await loadReports(reportsStatusFilter);
      }
      await loadOverview();
      setFeedbackBanner(response?.message || 'Administrative action recorded.');
      setConfirmAction(null);
    } catch (err) {
      setConfirmServerError(err.message || 'Unable to complete administrative action.');
    } finally {
      setConfirmSubmitting(false);
    }
  }

  const metrics = overview?.metrics;

  return (
    <AdminShell
      activeView={activeView}
      onSelectView={(nextView) => {
        setFeedbackBanner('');
        setActiveView(nextView);
      }}
      pendingReportsCount={metrics?.pendingReports || 0}
    >
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-lg">
        <div>
          <h1 data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface">
            Admin Console
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Platform moderation, account governance, and system oversight. Private user reflections remain excluded.
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={loadOverview} disabled={overviewLoading}>
          {overviewLoading ? 'Refreshing...' : 'Refresh metrics'}
        </Button>
      </header>

      {feedbackBanner && (
        <AlertBanner variant="success">{feedbackBanner}</AlertBanner>
      )}

      {overviewError && (
        <AlertBanner variant="error">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <span>{overviewError}</span>
            <Button type="button" variant="secondary" onClick={loadOverview}>
              Retry
            </Button>
          </div>
        </AlertBanner>
      )}

      {activeView === 'overview' && (
        <section aria-label="Admin overview" className="flex flex-col gap-gutter-xl">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface mb-gutter-md">
              System Overview
            </h2>
            {overviewLoading && !overview ? (
              <Card padding="lg">
                <p className="font-body text-body-md text-light-on-surface-variant">Loading live platform metrics...</p>
              </Card>
            ) : metrics ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
                <Card padding="lg" className="flex flex-col gap-gutter-xs">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Total Users</p>
                  <p className="font-headline text-headline-lg text-light-on-surface">{metrics.totalUsers}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {metrics.activeAccounts} active · {metrics.suspendedAccounts} suspended
                  </p>
                </Card>
                <Card padding="lg" className="flex flex-col gap-gutter-xs">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Active Users (7d)</p>
                  <p className="font-headline text-headline-lg text-light-on-surface">{metrics.activeUsers7d}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Distinct users with scheduled activity in last 7 days
                  </p>
                </Card>
                <Card padding="lg" className="flex flex-col gap-gutter-xs">
                  <p className="font-body text-label-sm text-light-on-surface-variant">New Registrations (7d)</p>
                  <p className="font-headline text-headline-lg text-light-on-surface">{metrics.newRegistrations7d}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Non-deleted accounts registered in last 7 days
                  </p>
                </Card>
                <Card padding="lg" className="flex flex-col gap-gutter-xs">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Active Circles</p>
                  <p className="font-headline text-headline-lg text-light-on-surface">{metrics.activeCircles}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Accountability circles open to members
                  </p>
                </Card>
                <Card padding="lg" className="flex flex-col gap-gutter-xs">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Pending Reports</p>
                  <p className="font-headline text-headline-lg text-light-on-surface">{metrics.pendingReports}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Submitted reports awaiting moderation review
                  </p>
                </Card>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <Card padding="lg" className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">Pending Moderation Queue</h3>
                <Button type="button" variant="secondary" onClick={() => setActiveView('moderation')}>
                  Open queue
                </Button>
              </div>
              {!overview?.pendingReportsPreview?.length ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No pending moderation reports awaiting review.
                </p>
              ) : (
                <ul className="divide-y divide-light-outline-variant">
                  {overview.pendingReportsPreview.map((r) => (
                    <li key={r.id} className="py-gutter-sm flex flex-col gap-0.5">
                      <span className="font-body text-body-md text-light-on-surface font-medium">
                        {r.circleName} · {r.reason}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Reporter: {r.reporterName}
                        {r.reportedUserName ? ` · Member: ${r.reportedUserName}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card padding="lg" className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">Recent Administrative Activity</h3>
                <Button type="button" variant="secondary" onClick={() => setActiveView('activity')}>
                  View all logs
                </Button>
              </div>
              {!overview?.recentAuditLogs?.length ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No administrative audit actions recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-light-outline-variant">
                  {overview.recentAuditLogs.map((log) => (
                    <li key={log.id} className="py-gutter-sm flex flex-col gap-0.5">
                      <span className="font-body text-body-md text-light-on-surface font-medium">
                        {log.action}: {log.targetSummary}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        By {log.adminName} ({log.adminRole})
                        {log.createdAt
                          ? ` · ${formatUserDate(log.createdAt, { dateFormat: adminDateFormat, timeZone: adminTimeZone })}`
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </section>
      )}

      {activeView === 'users' && (
        <AdminUsersSection
          users={usersData.users || []}
          pagination={usersData.pagination}
          loading={usersLoading}
          error={usersError}
          searchInput={usersSearchInput}
          statusFilter={usersStatusFilter}
          canSuspendUsers={permissions.canSuspendUsers}
          currentAdminId={overview?.admin?.id ?? authUser?.id}
          adminDateFormat={adminDateFormat}
          adminTimeZone={adminTimeZone}
          onSearchInputChange={setUsersSearchInput}
          onStatusFilterChange={(next) => {
            setUsersStatusFilter(next);
            setUsersPage(1);
          }}
          onSubmitSearch={(e) => {
            e.preventDefault();
            setUsersPage(1);
            setUsersSearchApplied(usersSearchInput.trim());
          }}
          onResetFilters={() => {
            setUsersSearchInput('');
            setUsersSearchApplied('');
            setUsersStatusFilter('All');
            setUsersPage(1);
          }}
          onPageChange={setUsersPage}
          onViewDetails={handleOpenUserDetails}
          onToggleUserStatus={openToggleUserConfirm}
        />
      )}

      {activeView === 'circles' && (
        <AdminCirclesSection
          circles={circlesList}
          statusFilter={circlesStatusFilter}
          searchInput={circlesSearchInput}
          loading={circlesLoading}
          error={circlesError}
          canRestrictCircles={permissions.canRestrictCircles}
          onStatusFilterChange={setCirclesStatusFilter}
          onSearchInputChange={setCirclesSearchInput}
          onSubmitSearch={(e) => {
            e.preventDefault();
            setCirclesSearchApplied(circlesSearchInput.trim());
          }}
          onResetFilters={() => {
            setCirclesSearchInput('');
            setCirclesSearchApplied('');
            setCirclesStatusFilter('All');
          }}
          onViewDetails={setCircleDetailsTarget}
          onToggleCircleStatus={openToggleCircleConfirm}
        />
      )}

      {activeView === 'challenges' && (
        <AdminChallengesSection
          challenges={overview?.challenges || []}
          adminDateFormat={adminDateFormat}
          adminTimeZone={adminTimeZone}
        />
      )}

      {activeView === 'moderation' && (
        <AdminModerationSection
          reports={reportsList}
          statusFilter={reportsStatusFilter}
          loading={reportsLoading}
          error={reportsError}
          canModerateReports={permissions.canModerateReports}
          adminDateFormat={adminDateFormat}
          adminTimeZone={adminTimeZone}
          onStatusFilterChange={setReportsStatusFilter}
          onStartDecision={openReportDecisionConfirm}
        />
      )}

      {activeView === 'activity' && (
        <AdminActivitySection
          logs={activityLogs}
          targetTypeFilter={activityTargetType}
          searchInput={activitySearchInput}
          loading={activityLoading}
          error={activityError}
          adminDateFormat={adminDateFormat}
          adminTimeZone={adminTimeZone}
          onTargetTypeChange={setActivityTargetType}
          onSearchInputChange={setActivitySearchInput}
          onSubmitSearch={(e) => {
            e.preventDefault();
            setActivitySearchApplied(activitySearchInput.trim());
          }}
          onResetFilters={() => {
            setActivitySearchInput('');
            setActivitySearchApplied('');
            setActivityTargetType('All');
          }}
        />
      )}

      {activeView === 'settings' && (
        <AdminSettingsSection
          adminProfile={overview?.admin || authUser}
          permissions={permissions}
        />
      )}

      <UserDetailsModal
        open={userDetailsOpen}
        loading={userDetailsLoading}
        error={userDetailsError}
        details={userDetails}
        adminDateFormat={adminDateFormat}
        adminTimeZone={adminTimeZone}
        canSuspendUsers={permissions.canSuspendUsers}
        currentAdminId={overview?.admin?.id ?? authUser?.id}
        onClose={() => {
          setUserDetailsOpen(false);
          setUserDetails(null);
        }}
        onToggleStatus={openToggleUserConfirm}
      />

      <CircleDetailsModal
        open={Boolean(circleDetailsTarget)}
        circle={circleDetailsTarget}
        adminDateFormat={adminDateFormat}
        adminTimeZone={adminTimeZone}
        canRestrictCircles={permissions.canRestrictCircles}
        onClose={() => setCircleDetailsTarget(null)}
        onToggleCircleStatus={openToggleCircleConfirm}
      />

      <AdminConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        description={confirmAction?.description}
        targetLabel={confirmAction?.targetLabel}
        confirmLabel={confirmAction?.confirmLabel}
        confirmTone={confirmAction?.confirmTone}
        extraCheckboxLabel={confirmAction?.extraCheckboxLabel}
        extraChecked={confirmExtraChecked}
        onExtraCheckedChange={setConfirmExtraChecked}
        submitting={confirmSubmitting}
        serverError={confirmServerError}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmSubmit}
      />
    </AdminShell>
  );
}
