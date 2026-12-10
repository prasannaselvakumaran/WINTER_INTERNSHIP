import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

const onboardedUser = {
  id: 1,
  fullName: 'Alex Rivera',
  email: 'alex@example.com',
  role: 'USER',
  status: 'Active',
  onboardingCompleted: true,
  timezone: 'UTC',
  dateFormat: 'MMM D, YYYY'
};

function makeSettingsPayload(overrides = {}) {
  return {
    profile: {
      id: 1,
      fullName: 'Alex Rivera',
      email: 'alex@example.com',
      role: 'USER',
      status: 'Active',
      onboardingCompleted: true,
      timezone: 'UTC',
      dateFormat: 'MMM D, YYYY',
      reminderPreference: '15 minutes before activity',
      notifyUpcoming: true,
      notifyMissed: true,
      notifyWeekly: true,
      notifyPartner: true,
      notifyCircles: false,
      privacyVisibility: 'circles_and_partner',
      privacyProgressLevel: 'status_only',
      createdAt: '2026-11-01T10:00:00Z'
    },
    sessions: [
      { id: 1, userAgent: 'Chrome Windows', ipAddress: '127.0.0.1', createdAt: '2026-12-09T03:00:00Z', isCurrent: true },
      { id: 2, userAgent: 'Firefox Laptop', ipAddress: '127.0.0.2', createdAt: '2026-12-08T10:00:00Z', isCurrent: false }
    ],
    capabilities: {
      inAppReminders: true,
      emailDelivery: false,
      pushDelivery: false
    },
    ...overrides
  };
}

function renderProfile({ initialUser = onboardedUser } = {}) {
  return render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Profile & Settings Screen', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads real user profile, edits info, changes timezone & date format, toggles notifications & privacy, and exports data', async () => {
    const user = userEvent.setup();
    const initial = makeSettingsPayload();
    const updatedInfo = makeSettingsPayload({
      profile: { ...initial.profile, fullName: 'Alex M. Rivera', email: 'alex.m@example.com' }
    });
    const updatedPref = makeSettingsPayload({
      profile: { ...updatedInfo.profile, timezone: 'America/New_York', dateFormat: 'DD/MM/YYYY' }
    });
    const updatedNotif = makeSettingsPayload({
      profile: { ...updatedPref.profile, notifyUpcoming: false, notifyCircles: true }
    });
    const updatedPriv = makeSettingsPayload({
      profile: { ...updatedNotif.profile, privacyVisibility: 'private' }
    });

    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(initial), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: updatedInfo.profile, message: 'Profile updated.' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: updatedPref.profile, message: 'Preferences saved.' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: updatedNotif.profile, message: 'Notification settings updated.' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: updatedPriv.profile, message: 'Privacy preferences saved.' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ exportedAt: '2026-12-09', goals: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderProfile();

    await waitFor(() => {
      expect(screen.getByLabelText('Full name')).toHaveValue('Alex Rivera');
    });
    expect(screen.getByText(/Member since Nov 1, 2026/i)).toBeInTheDocument();
    expect(screen.getByText(/Email and push delivery channels are not configured/i)).toBeInTheDocument();

    // Update name + email
    await user.clear(screen.getByLabelText('Full name'));
    await user.type(screen.getByLabelText('Full name'), 'Alex M. Rivera');
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'alex.m@example.com');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));

    await waitFor(() => {
      expect(screen.getByText('Profile updated.')).toBeInTheDocument();
    });

    // Change Date format -> DD/MM/YYYY
    await user.selectOptions(screen.getByLabelText('Date format'), 'DD/MM/YYYY');
    await waitFor(() => {
      expect(screen.getByText('Preferences saved.')).toBeInTheDocument();
    });
    expect(document.getElementById('pref-preview')).toHaveTextContent('08/12/2026');

    // Toggle notification checkbox
    await user.click(screen.getByLabelText(/Upcoming activity reminders/i));
    await waitFor(() => {
      expect(screen.getByText('Notification settings updated.')).toBeInTheDocument();
    });

    // Update privacy setting
    await user.selectOptions(screen.getByLabelText('Profile visibility'), 'private');
    await waitFor(() => {
      expect(screen.getByText('Privacy preferences saved.')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Shared progress permissions')).toBeDisabled();

    // Download data archive
    await user.click(screen.getByRole('button', { name: 'Download data archive' }));
    await waitFor(() => {
      expect(screen.getByText('Personal data archive generated and downloaded.')).toBeInTheDocument();
    });
  }, 15000);

  it('handles password updates, session revocation, logout, and confirmed account deletion', async () => {
    const user = userEvent.setup();
    const initial = makeSettingsPayload();
    const revokedSessionsPayload = makeSettingsPayload({ sessions: [initial.sessions[0]] });

    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(initial), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect.' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Password updated. Other browser sessions were signed out.' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(revokedSessionsPayload), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, message: 'Your account has been permanently deleted.' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderProfile();

    await waitFor(() => {
      expect(screen.getByText('2 active sessions recorded for this account')).toBeInTheDocument();
    });

    // Test invalid current password error
    await user.type(screen.getByLabelText('Current password'), 'WrongPass1');
    await user.type(screen.getByLabelText('New password'), 'NewStr0ng!Pass2');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewStr0ng!Pass2');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => {
      expect(screen.getByText('Current password is incorrect.')).toBeInTheDocument();
    });

    // Valid password update
    await user.clear(screen.getByLabelText('Current password'));
    await user.type(screen.getByLabelText('Current password'), 'Str0ng!Pass2026');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => {
      expect(screen.getByText('Password updated. Other browser sessions were signed out.')).toBeInTheDocument();
      expect(screen.getByText('1 active session recorded for this account')).toBeInTheDocument();
    });

    // Delete account modal enforces explicit DELETE confirmation and password before calling API
    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Current password'), 'NewStr0ng!Pass2');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm deletion' }));
    expect(screen.getByText('Type DELETE in all caps to confirm permanent deletion.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/Type DELETE to confirm/i), 'DELETE');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm deletion' }));

    // Redirected to /sign-in after account deletion
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    });
  }, 15000);

  it('handles load retry, revoking other sessions, and full logout redirecting to sign-in', async () => {
    const user = userEvent.setup();
    const initial = makeSettingsPayload();
    const afterRevoke = makeSettingsPayload({ sessions: [initial.sessions[0]] });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Profile fetch failed' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(initial), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ revokedCount: 1, message: 'All other sessions signed out.' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(afterRevoke), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderProfile();
    await waitFor(() => {
      expect(screen.getByText('Profile fetch failed')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByText('Firefox Laptop · 127.0.0.2')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Sign out other sessions' }));
    await waitFor(() => {
      expect(screen.getByText('All other sessions signed out.')).toBeInTheDocument();
    });

    const signOutButtons = screen.getAllByRole('button', { name: 'Sign out' });
    await user.click(signOutButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    });
  }, 15000);
});
