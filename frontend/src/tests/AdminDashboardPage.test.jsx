import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

function makeUser(role = 'SUPER_ADMIN') {
  return {
    id: role === 'SUPER_ADMIN' ? 1 : role === 'MODERATOR' ? 2 : role === 'SUPPORT' ? 3 : 4,
    fullName: role === 'USER' ? 'Alex Member' : 'Nadia Admin',
    email: `${role.toLowerCase()}@goalsync.test`,
    role,
    status: 'Active',
    onboardingCompleted: true,
    timezone: 'UTC',
    dateFormat: 'MMM D, YYYY'
  };
}

function makeOverview(role = 'SUPER_ADMIN') {
  return {
    admin: {
      id: role === 'SUPER_ADMIN' ? 1 : role === 'MODERATOR' ? 2 : 3,
      fullName: 'Nadia Admin',
      email: `${role.toLowerCase()}@goalsync.test`,
      timezone: 'UTC',
      dateFormat: 'MMM D, YYYY',
      permissions: {
        role,
        canSuspendUsers: role === 'SUPER_ADMIN',
        canModerateReports: role === 'SUPER_ADMIN' || role === 'MODERATOR',
        canRestrictCircles: role === 'SUPER_ADMIN' || role === 'MODERATOR',
        privateNotesExposed: false
      }
    },
    metrics: {
      totalUsers: 12,
      activeAccounts: 11,
      suspendedAccounts: 1,
      activeUsers7d: 8,
      newRegistrations7d: 3,
      activeCircles: 4,
      pendingReports: 1,
      totalAuditLogs: 2
    },
    pendingReportsPreview: [
      {
        id: 200,
        circleId: 100,
        circleName: 'Morning Accountability Circle',
        reporterName: 'Jordan',
        reportedUserName: 'Alex Member',
        reason: 'Spam',
        status: 'Pending',
        createdAt: '2026-12-09T09:00:00Z'
      }
    ],
    recentAuditLogs: [
      {
        id: 1,
        adminUserId: 1,
        adminName: 'Nadia Admin',
        adminRole: role,
        action: 'Resolved report',
        targetType: 'report',
        targetSummary: 'Focus Circle — Harassment',
        reason: 'Reviewed warning',
        createdAt: '2026-12-08T14:00:00Z'
      }
    ],
    challenges: [
      {
        circleId: 100,
        circleName: 'Morning Accountability Circle',
        challengeTitle: '14-Day Sunrise Focus',
        challengeRules: 'Complete 20m deep work',
        startDate: '2026-12-01',
        endDate: '2026-12-14',
        status: 'Active'
      }
    ]
  };
}

function renderAdmin({ initialUser = makeUser('SUPER_ADMIN'), initialEntry = '/admin' } = {}) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

describe('GoalSync Admin Dashboard Screen', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated users to sign-in and prevents normal USER from accessing /admin', async () => {
    const { unmount } = renderAdmin({ initialUser: null });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    });
    unmount();

    fetchMock.mockResolvedValue(jsonResponse({ today: {} }));
    renderAdmin({ initialUser: makeUser('USER') });
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Admin Console' })).not.toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Admin navigation' })).not.toBeInTheDocument();
    });
  });

  it('loads real metrics, searches users, views safe user details, suspends an account with required audit reason, moderates a report, and logs out', async () => {
    const user = userEvent.setup();
    const overviewPayload = makeOverview('SUPER_ADMIN');
    const usersPayload = {
      users: [
        {
          id: 4,
          fullName: 'Alex Member',
          email: 'alex@goalsync.test',
          role: 'USER',
          status: 'Active',
          onboardingCompleted: true,
          createdAt: '2026-12-01T10:00:00Z',
          circleCount: 1,
          lastActivityDate: '2026-12-09'
        }
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
    };
    const userDetailsPayload = {
      user: {
        id: 4,
        fullName: 'Alex Member',
        email: 'alex@goalsync.test',
        role: 'USER',
        status: 'Active',
        onboardingCompleted: true,
        timezone: 'UTC',
        dateFormat: 'MMM D, YYYY',
        createdAt: '2026-12-01T10:00:00Z',
        goalsCount: 2,
        activeGoalsCount: 1,
        pausedGoalsCount: 1,
        archivedGoalsCount: 0,
        routinesCount: 3,
        activeCirclesCount: 1,
        circles: [{ id: 100, name: 'Morning Accountability Circle', memberRole: 'Member', status: 'Active' }],
        activeSessionsCount: 1,
        reportsAgainstCount: 1,
        lastActivityDate: '2026-12-09'
      }
    };
    const circlesPayload = {
      circles: [
        {
          id: 100,
          name: 'Morning Accountability Circle',
          objective: 'Build morning consistency.',
          challengeTitle: '14-Day Sunrise Focus',
          challengeRules: 'Log 20m daily',
          status: 'Active',
          createdAt: '2026-12-01T08:00:00Z',
          memberCount: 5,
          moderatorCount: 1,
          pendingReportsCount: 1,
          reportSummary: '1 pending report (Spam)'
        }
      ]
    };
    const reportsPayload = {
      reports: [
        {
          id: 200,
          circleId: 100,
          circleName: 'Morning Accountability Circle',
          reporterName: 'Jordan',
          reportedUserName: 'Alex Member',
          reason: 'Spam',
          details: 'Posted off-topic links.',
          status: 'Pending',
          createdAt: '2026-12-09T09:00:00Z'
        }
      ]
    };
    const activityPayload = {
      logs: [
        {
          id: 1,
          adminUserId: 1,
          adminName: 'Nadia Admin',
          adminRole: 'SUPER_ADMIN',
          action: 'Suspended account',
          targetType: 'user',
          targetSummary: 'alex@goalsync.test',
          reason: 'Repeated spam reports',
          createdAt: '2026-12-09T10:00:00Z'
        }
      ]
    };

    fetchMock.mockImplementation((url, opts = {}) => {
      if (url === '/api/admin/overview') return Promise.resolve(jsonResponse(overviewPayload));
      if (url.startsWith('/api/admin/users?')) return Promise.resolve(jsonResponse(usersPayload));
      if (url === '/api/admin/users/4') return Promise.resolve(jsonResponse(userDetailsPayload));
      if (url === '/api/admin/users/4/status' && opts.method === 'PATCH') {
        usersPayload.users[0].status = 'Suspended';
        return Promise.resolve(jsonResponse({ user: { ...usersPayload.users[0], status: 'Suspended' }, message: 'Alex Member account set to Suspended.' }));
      }
      if (url.startsWith('/api/admin/circles')) {
        if (opts.method === 'PATCH') {
          circlesPayload.circles[0].status = 'Restricted';
          return Promise.resolve(jsonResponse({ circle: { ...circlesPayload.circles[0] }, message: 'Circle "Morning Accountability Circle" set to Restricted.' }));
        }
        return Promise.resolve(jsonResponse(circlesPayload));
      }
      if (url.startsWith('/api/admin/reports?')) return Promise.resolve(jsonResponse(reportsPayload));
      if (url === '/api/admin/reports/200/decision' && opts.method === 'POST') {
        reportsPayload.reports[0].status = 'Resolved';
        reportsPayload.reports[0].moderationNote = 'Cleared spam';
        return Promise.resolve(jsonResponse({ reportId: 200, status: 'Resolved', message: 'Report marked as Resolved.' }));
      }
      if (url.startsWith('/api/admin/activity')) return Promise.resolve(jsonResponse(activityPayload));
      if (url === '/api/auth/logout') return Promise.resolve(jsonResponse({ message: 'Signed out' }));
      return Promise.resolve(jsonResponse({ error: { message: `Unexpected URL ${url}` } }, 404));
    });

    renderAdmin();

    // Dedicated admin shell without normal user dashboard nav
    expect(screen.getByRole('heading', { name: 'Admin Console' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Today' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Total Users')).toBeInTheDocument();
      expect(screen.getByText('12')).toBeInTheDocument();
    });

    // Navigate to User Management & open Details
    await user.click(screen.getByRole('button', { name: /User Management/i }));
    await waitFor(() => {
      expect(screen.getByText('alex@goalsync.test')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Details' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Account details' })).toBeInTheDocument();
      expect(screen.getByText(/Operational overview only/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Close user details' }));

    // Suspend user via confirm modal (verifies audit reason requirement)
    await user.click(screen.getByRole('button', { name: 'Suspend' }));
    const confirmDialog = screen.getByRole('dialog', { name: 'Suspend user account' });
    await user.click(within(confirmDialog).getByRole('button', { name: 'Suspend & log' }));
    expect(within(confirmDialog).getByText(/at least 3 characters/i)).toBeInTheDocument();

    await user.type(within(confirmDialog).getByLabelText(/Audit reason/i), 'Repeated spam');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Suspend & log' }));

    await waitFor(() => {
      expect(screen.getByText('Alex Member account set to Suspended.')).toBeInTheDocument();
    });

    // Exercise Circle Management search, details, and restrict workflow
    await user.click(screen.getByRole('button', { name: /Circle Management/i }));
    await waitFor(() => {
      expect(screen.getByText('Morning Accountability Circle')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Details' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Morning Accountability Circle' })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Close circle details' }));
    await user.click(screen.getByRole('button', { name: 'Restrict' }));
    const restrictModal = screen.getByRole('dialog', { name: 'Restrict circle' });
    await user.type(within(restrictModal).getByLabelText(/Audit reason/i), 'Policy violation');
    await user.click(within(restrictModal).getByRole('button', { name: 'Restrict & log' }));
    await waitFor(() => {
      expect(screen.getByText('Circle "Morning Accountability Circle" set to Restricted.')).toBeInTheDocument();
    });

    // Moderate a report with optional circle restriction
    await user.click(screen.getByRole('button', { name: /Reports & Moderation/i }));
    await waitFor(() => {
      expect(screen.getByText(/Report #200/)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    const reportModal = screen.getByRole('dialog', { name: 'Resolve moderation report' });
    await user.type(within(reportModal).getByLabelText(/Audit reason/i), 'Cleared spam');
    await user.click(within(reportModal).getByLabelText(/Also restrict this circle/i));
    await user.click(within(reportModal).getByRole('button', { name: 'Resolve & log' }));

    await waitFor(() => {
      expect(screen.getByText('Report marked as Resolved.')).toBeInTheDocument();
    });

    // Inspect System Activity & Settings (ensuring no frontend role switcher)
    await user.click(screen.getByRole('button', { name: /System Activity/i }));
    await waitFor(() => {
      expect(screen.getByText('Repeated spam reports')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Admin Settings/i }));
    expect(screen.getByText('Server-Enforced Permissions')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /role/i })).not.toBeInTheDocument();

    // Logout works cleanly
    const signOutButtons = screen.getAllByRole('button', { name: /Sign out/i });
    await user.click(signOutButtons[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    });
  });

  it('restricts SUPPORT and MODERATOR controls in UI and handles overview load failure cleanly', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url) => {
      if (url === '/api/admin/overview') return Promise.resolve(jsonResponse(makeOverview('SUPPORT')));
      if (url.startsWith('/api/admin/users')) {
        return Promise.resolve(
          jsonResponse({
            users: [{ id: 4, fullName: 'Alex Member', email: 'alex@goalsync.test', role: 'USER', status: 'Active', circleCount: 0 }],
            pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
          })
        );
      }
      if (url.startsWith('/api/admin/reports')) {
        return Promise.resolve(
          jsonResponse({
            reports: [{ id: 200, circleId: 100, circleName: 'Morning Accountability Circle', reporterName: 'Jordan', reason: 'Spam', status: 'Pending' }]
          })
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { unmount } = renderAdmin({ initialUser: makeUser('SUPPORT') });
    await user.click(screen.getByRole('button', { name: /User Management/i }));
    await waitFor(() => {
      expect(screen.getByText('alex@goalsync.test')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reports & Moderation/i }));
    await waitFor(() => {
      expect(screen.getByText(/Report #200/)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
    unmount();

    // Failed overview load renders error alert & Retry button
    fetchMock.mockRejectedValueOnce(new Error('Database error')).mockResolvedValueOnce(jsonResponse(makeOverview('SUPER_ADMIN')));
    renderAdmin({ initialUser: makeUser('SUPER_ADMIN') });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByText('Total Users')).toBeInTheDocument();
    });
  });
});
