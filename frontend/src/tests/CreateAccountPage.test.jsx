import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

function renderCreateAccount({ initialUser = null } = {}) {
  return render(
    <MemoryRouter initialEntries={['/create-account']}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Create Account Screen', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates empty fields, invalid email, weak password, and password mismatch inline', async () => {
    const user = userEvent.setup();
    renderCreateAccount();

    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Check the highlighted fields and try again.')).toBeInTheDocument();
    expect(screen.getByText('Enter your full name.')).toBeInTheDocument();
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Create a password.')).toBeInTheDocument();
    expect(screen.getByText('Confirm your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveFocus();

    await user.type(screen.getByLabelText('Full name'), 'Alex Rivera');
    await user.type(screen.getByLabelText('Email'), 'not-valid');
    await user.type(screen.getByLabelText('Password'), 'short');
    expect(screen.getByText('Weak')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Confirm password'), 'different');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      screen.getByText('Enter a valid email address (e.g. name@domain.com).')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Use at least 8 characters with at least one letter and one number.')
    ).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!');
    expect(screen.getByText('Strong')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Confirm password'));
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPass123!');
    expect(screen.queryByText('Passwords do not match.')).not.toBeInTheDocument();
  });

  it('toggles visibility on both password and confirm password inputs', async () => {
    const user = userEvent.setup();
    renderCreateAccount();

    const passInput = screen.getByLabelText('Password');
    const confirmInput = screen.getByLabelText('Confirm password');

    expect(passInput).toHaveAttribute('type', 'password');
    expect(confirmInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passInput).toHaveAttribute('type', 'text');
    expect(confirmInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(confirmInput).toHaveAttribute('type', 'text');
  });

  it('shows duplicate email error returned by the server', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'An account with this email address already exists.',
            fields: {
              email: 'An account with this email address already exists.'
            }
          }
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderCreateAccount();

    await user.type(screen.getByLabelText('Full name'), 'Alex Rivera');
    await user.type(screen.getByLabelText('Email'), 'alex@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123');
    await user.type(screen.getByLabelText('Confirm password'), 'Password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(screen.getAllByText('An account with this email address already exists.')).toHaveLength(2);
    });
  });

  it('displays server failure message when API returns 500', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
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

    renderCreateAccount();

    await user.type(screen.getByLabelText('Full name'), 'Alex Rivera');
    await user.type(screen.getByLabelText('Email'), 'alex@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123');
    await user.type(screen.getByLabelText('Confirm password'), 'Password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(
        screen.getByText('A server error occurred while processing your request. Please try again.')
      ).toBeInTheDocument();
    });
  });

  it('shows loading and success state on valid registration and redirects to onboarding', async () => {
    const user = userEvent.setup();
    let resolveRegister;
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRegister = resolve;
        })
    );

    renderCreateAccount();

    await user.type(screen.getByLabelText('Full name'), 'Samira Patel');
    await user.type(screen.getByLabelText('Email'), 'samira@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123');
    await user.type(screen.getByLabelText('Confirm password'), 'Password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    const loadingBtn = screen.getByRole('button', { name: /Creating account/i });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');

    resolveRegister(
      new Response(
        JSON.stringify({
          user: {
            id: 5,
            fullName: 'Samira Patel',
            email: 'samira@example.com',
            role: 'USER',
            status: 'Active',
            onboardingCompleted: false
          }
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Account created' })).toBeInTheDocument();
    });
    expect(
      screen.getByText('Welcome, Samira Patel. Redirecting you to set up your first goal…')
    ).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'Create your first goal' })).toBeInTheDocument();
      },
      { timeout: 2500 }
    );
  });

  it('navigates to Sign In when clicking the Sign in footer link', async () => {
    const user = userEvent.setup();
    renderCreateAccount();

    await user.click(screen.getByRole('link', { name: 'Sign in' }));
    expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
  });
});
