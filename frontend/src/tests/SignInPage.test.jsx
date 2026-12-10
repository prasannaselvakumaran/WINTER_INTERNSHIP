import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

function renderApp({ initialEntries = ['/sign-in'], initialUser = null } = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Sign In Screen & Protected Routes', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates empty fields and invalid email, clearing errors as user types', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getAllByRole('alert')).toHaveLength(3);
    expect(screen.getByText('Check the highlighted fields and try again.')).toBeInTheDocument();
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();

    await user.type(screen.getByLabelText('Email'), 'invalid-email');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      screen.getByText('Enter a valid email address (e.g. name@domain.com).')
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'alex@example.com');
    expect(
      screen.queryByText('Enter a valid email address (e.g. name@domain.com).')
    ).not.toBeInTheDocument();
  });

  it('toggles password visibility with accessible attributes', async () => {
    const user = userEvent.setup();
    renderApp();

    const passwordInput = screen.getByLabelText('Password');
    const toggleBtn = screen.getByRole('button', { name: 'Show password' });

    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggleBtn);

    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('shows loading state during submission and displays invalid-credential errors', async () => {
    const user = userEvent.setup();
    let resolveLogin;
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    renderApp();

    await user.type(screen.getByLabelText('Email'), 'alex@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrongpass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const loadingBtn = screen.getByRole('button', { name: /Signing in/i });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');

    resolveLogin(
      new Response(
        JSON.stringify({
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' }
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await waitFor(() => {
      expect(screen.getByText('Invalid email or password.')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('displays server error message when backend or network fails', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'INTERNAL_ERROR',
            message: 'A server error occurred while processing your request. Please try again.'
          }
        }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderApp();

    await user.type(screen.getByLabelText('Email'), 'alex@example.com');
    await user.type(screen.getByLabelText('Password'), 'ValidPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(
        screen.getByText('A server error occurred while processing your request. Please try again.')
      ).toBeInTheDocument();
    });
  });

  it('redirects onboarded user to /today on valid login and unonboarded user to /onboarding', async () => {
    const user = userEvent.setup();

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: 1,
              fullName: 'Alex Rivera',
              email: 'alex@example.com',
              role: 'USER',
              status: 'Active',
              onboardingCompleted: true
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            date: '2026-12-08',
            commitments: [],
            summary: {
              total: 0,
              completedTotal: 0,
              remaining: 0,
              missed: 0,
              partiallyCompleted: 0,
              rescheduled: 0,
              skipped: 0
            },
            streaks: { current: 0, best: 0 },
            weekOverview: { rangeLabel: 'Dec 7 – Dec 13', days: [] },
            interventions: [],
            recovery: { recommended: false, daysAway: 0, routines: [] },
            rescheduleSlots: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    renderApp();
    await user.type(screen.getByLabelText('Email'), 'alex@example.com');
    await user.type(screen.getByLabelText('Password'), 'ValidPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    });
  });

  it('redirects unonboarded user to /onboarding and admin user to /admin', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 4,
            fullName: 'New User',
            email: 'new@example.com',
            role: 'USER',
            status: 'Active',
            onboardingCompleted: false
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const { unmount } = renderApp();
    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.type(screen.getByLabelText('Password'), 'ValidPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create your first goal' })).toBeInTheDocument();
    });
    unmount();

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 2,
            fullName: 'Jordan Mercer',
            email: 'jordan@example.com',
            role: 'SUPER_ADMIN',
            status: 'Active',
            onboardingCompleted: true
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderApp();
    await user.type(screen.getByLabelText('Email'), 'jordan@example.com');
    await user.type(screen.getByLabelText('Password'), 'AdminPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin Console' })).toBeInTheDocument();
    });
  });

  it('navigates to forgot password, pre-fills email, submits reset, and returns to sign in', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: 'If an account exists for alex@example.com, a reset link has been sent.'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderApp();

    await user.type(screen.getByLabelText('Email'), 'alex@example.com');
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));

    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('alex@example.com');

    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(
        screen.getByText('If an account exists for alex@example.com, a reset link has been sent.')
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Back to sign in/i }));
    expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
  });

  it('navigates to create-account from the sign-in footer link', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
  });

  it('blocks unauthenticated access to protected routes and handles logout cleanly', async () => {
    const user = userEvent.setup();

    // 1. Unauthenticated access to /today redirects to /sign-in
    const { unmount } = renderApp({ initialEntries: ['/today'], initialUser: null });
    expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    unmount();

    // 2. Non-admin access to /admin shows permission restriction
    const { unmount: unmountAdmin } = renderApp({
      initialEntries: ['/admin'],
      initialUser: {
        id: 1,
        fullName: 'Alex Rivera',
        email: 'alex@example.com',
        role: 'USER',
        onboardingCompleted: true
      }
    });
    expect(screen.getByText('You do not have permission to access this area.')).toBeInTheDocument();
    unmountAdmin();

    // 3. Authenticated logout revokes session and redirects to /sign-in
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            date: '2026-12-08',
            commitments: [],
            summary: {
              total: 0,
              completedTotal: 0,
              remaining: 0,
              missed: 0,
              partiallyCompleted: 0,
              rescheduled: 0,
              skipped: 0
            },
            streaks: { current: 0, best: 0 },
            weekOverview: { rangeLabel: 'Dec 7 – Dec 13', days: [] },
            interventions: [],
            recovery: { recommended: false, daysAway: 0, routines: [] },
            rescheduleSlots: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );

    renderApp({
      initialEntries: ['/today'],
      initialUser: {
        id: 1,
        fullName: 'Alex Rivera',
        email: 'alex@example.com',
        role: 'USER',
        onboardingCompleted: true
      }
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    );
  });
});
