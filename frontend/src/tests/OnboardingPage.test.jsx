import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

const unonboardedUser = {
  id: 10,
  fullName: 'Alex Rivera',
  email: 'alex@example.com',
  role: 'USER',
  status: 'Active',
  onboardingCompleted: false
};

function renderOnboarding({ initialUser = unonboardedUser } = {}) {
  return render(
    <MemoryRouter initialEntries={['/onboarding']}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Onboarding Screen', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated users to sign-in and already-onboarded users to today', async () => {
    const { unmount } = renderOnboarding({ initialUser: null });
    expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    unmount();

    fetchMock.mockResolvedValueOnce(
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

    renderOnboarding({ initialUser: { ...unonboardedUser, onboardingCompleted: true } });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    });
  });

  it('starts without saved sample data, validates Step 1, and preserves entered values across steps', async () => {
    const user = userEvent.setup();
    renderOnboarding();

    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByLabelText('Goal title')).toHaveValue('');

    await user.click(screen.getByRole('button', { name: /Continue to routine/i }));
    expect(screen.getByText('Enter a title for your goal.')).toBeInTheDocument();
    expect(screen.getByLabelText('Goal title')).toHaveFocus();

    await user.click(screen.getByRole('radio', { name: 'Learning' }));
    await user.type(screen.getByLabelText('Goal title'), 'Learn TypeScript deeply');
    await user.type(screen.getByLabelText('Description (optional)'), 'Build reliable apps');
    await user.type(screen.getByLabelText('Target date (optional)'), '2026-12-31');
    await user.click(screen.getByRole('radio', { name: 'High' }));

    await user.click(screen.getByRole('button', { name: /Continue to routine/i }));
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your first routine' })).toBeInTheDocument();

    // Go back and confirm entered Step 1 values are preserved
    await user.click(screen.getByRole('button', { name: /Back/i }));
    expect(screen.getByLabelText('Goal title')).toHaveValue('Learn TypeScript deeply');
    expect(screen.getByLabelText('Description (optional)')).toHaveValue('Build reliable apps');
    expect(screen.getByLabelText('Target date (optional)')).toHaveValue('2026-12-31');
    expect(screen.getByRole('radio', { name: 'Learning' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'High' })).toHaveAttribute('aria-checked', 'true');
  });

  it('validates Step 2 routine fields, prevents contradictory frequency/weekdays, and supports flexible mode', async () => {
    const user = userEvent.setup();
    renderOnboarding();

    await user.type(screen.getByLabelText('Goal title'), 'Run a 5K');
    await user.click(screen.getByRole('button', { name: /Continue to routine/i }));

    // Empty routine name and minimum effort should fail validation
    await user.click(screen.getByRole('button', { name: /Review commitment/i }));
    expect(screen.getByText('Enter a routine name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a minimum acceptable effort for busy days.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Routine name'), 'Morning jog');
    await user.type(screen.getByLabelText('Minimum acceptable effort'), '5 min brisk walk');

    // Auto frequency updates dynamically as weekdays toggle
    expect(screen.getByText('3 sessions / week')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sat' }));
    expect(screen.getByText('4 sessions / week')).toBeInTheDocument();

    // Deselecting all days triggers weekday validation error
    for (const day of ['Mon', 'Wed', 'Fri', 'Sat']) {
      await user.click(screen.getByRole('button', { name: day }));
    }
    expect(screen.getByText('0 sessions / week')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Review commitment/i }));
    expect(screen.getByText('Select at least one day.')).toBeInTheDocument();

    // Switch to flexible weekly target mode
    await user.click(screen.getByRole('button', { name: /Flexible weekly target/i }));
    await user.selectOptions(screen.getByLabelText('Weekly session target'), '4');
    await user.selectOptions(screen.getByLabelText('Expected effort'), '30');

    await user.click(screen.getByRole('button', { name: /Review commitment/i }));

    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
    expect(screen.getByText('4 flexible sessions · 120 min/wk')).toBeInTheDocument();
    expect(screen.getByText(/4x per week \(any days\)/i)).toBeInTheDocument();
    expect(screen.getByText('5 min brisk walk (qualifies for streak)')).toBeInTheDocument();
  });

  it('completes onboarding, submits exact user payload to API, and redirects to /today', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { ...unonboardedUser, onboardingCompleted: true },
            goal: { id: 1, title: 'Read 12 books' },
            routine: { id: 1, name: 'Evening reading' }
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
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

    renderOnboarding();

    await user.click(screen.getByRole('radio', { name: 'Learning' }));
    await user.type(screen.getByLabelText('Goal title'), 'Read 12 books');
    await user.click(screen.getByRole('button', { name: 'No target date' }));
    await user.click(screen.getByRole('button', { name: /Continue to routine/i }));

    await user.type(screen.getByLabelText('Routine name'), 'Evening reading');
    await user.selectOptions(screen.getByLabelText('Preferred time'), '6:30 PM');
    await user.selectOptions(screen.getByLabelText('Expected effort'), '30');
    await user.type(screen.getByLabelText('Minimum acceptable effort'), '5 pages');
    await user.click(screen.getByRole('button', { name: /Review commitment/i }));

    // Confirm edit link navigates back preserving values
    await user.click(screen.getByRole('button', { name: 'Edit goal' }));
    expect(screen.getByLabelText('Goal title')).toHaveValue('Read 12 books');
    await user.click(screen.getByRole('button', { name: /Continue to routine/i }));
    await user.click(screen.getByRole('button', { name: /Review commitment/i }));

    await user.click(screen.getByRole('button', { name: /Confirm & go to Today/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/onboarding/complete',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({
          goal: {
            title: 'Read 12 books',
            description: null,
            category: 'Learning',
            priority: 'Medium',
            targetDate: null
          },
          routine: {
            name: 'Evening reading',
            scheduleType: 'fixed',
            scheduledDays: ['Mon', 'Wed', 'Fri'],
            weeklyTarget: 3,
            preferredTime: '6:30 PM',
            expectedMinutes: 30,
            minimumEffort: '5 pages',
            reminderSetting: '15 min before'
          }
        })
      })
    );
  });

  it('displays server error on Step 3 if onboarding submission fails and supports Use defaults', async () => {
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

    renderOnboarding();

    await user.click(screen.getByRole('button', { name: 'Use defaults' }));
    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
    expect(screen.getByText('Build a consistent morning reading habit')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirm & go to Today/i }));

    await waitFor(() => {
      expect(
        screen.getByText('A server error occurred while processing your request. Please try again.')
      ).toBeInTheDocument();
    });

    // Preserves entered values after error when returning to edit previous steps
    await user.click(screen.getByRole('button', { name: 'Edit goal' }));
    expect(screen.getByLabelText('Goal title')).toHaveValue(
      'Build a consistent morning reading habit'
    );
  });

  it('redirects Step 3 nav click from Step 1 to Step 2 with validation feedback and clears target date via No target date', async () => {
    const user = userEvent.setup();
    renderOnboarding();

    await user.type(screen.getByLabelText('Goal title'), 'Learn SQL');
    await user.type(screen.getByLabelText('Target date (optional)'), '2026-12-31');
    expect(screen.getByLabelText('Target date (optional)')).toHaveValue('2026-12-31');
    await user.click(screen.getByRole('button', { name: 'No target date' }));
    expect(screen.getByLabelText('Target date (optional)')).toHaveValue('');

    // Clicking Step 3 directly in nav from Step 1 lands on Step 2 and validates Step 2 fields
    await user.click(screen.getByRole('button', { name: '3. Review & confirm' }));
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Enter a routine name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a minimum acceptable effort for busy days.')).toBeInTheDocument();
  });
});
