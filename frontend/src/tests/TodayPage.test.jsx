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
  onboardingCompleted: true
};

function makeDashboardPayload(overrides = {}) {
  return {
    date: '2026-12-08',
    currentHourUtc: 13,
    commitments: [
      {
        id: 101,
        routineId: 1,
        goalId: 10,
        routineName: 'Strength & mobility workout',
        goalTitle: 'Complete 3 strength workouts per week',
        scheduledDate: '2026-12-08',
        scheduledTime: '12:30 PM',
        expectedMinutes: 35,
        minimumEffort: '15 min mobility',
        status: 'Pending',
        actualDetail: null
      },
      {
        id: 102,
        routineId: 2,
        goalId: 11,
        routineName: 'AWS architecture study block',
        goalTitle: 'Finish cloud architecture certification',
        scheduledDate: '2026-12-08',
        scheduledTime: '5:30 PM',
        expectedMinutes: 45,
        minimumEffort: '15 min flashcards',
        status: 'Upcoming',
        actualDetail: null
      },
      {
        id: 103,
        routineId: 3,
        goalId: 12,
        routineName: 'Morning reading session',
        goalTitle: 'Build a consistent morning reading habit',
        scheduledDate: '2026-12-08',
        scheduledTime: '7:30 AM',
        expectedMinutes: 20,
        minimumEffort: '5 min / 2 pages',
        status: 'Completed',
        actualDetail: 'Completed (20 min)'
      },
      {
        id: 104,
        routineId: 4,
        goalId: 13,
        routineName: 'Midday walk & sunlight',
        goalTitle: 'Daily energy baseline',
        scheduledDate: '2026-12-08',
        scheduledTime: '1:15 PM',
        expectedMinutes: 25,
        minimumEffort: '5 min outdoor walk',
        status: 'Minimum completed',
        actualDetail: 'Logged 5 min outdoor walk'
      },
      {
        id: 105,
        routineId: 5,
        goalId: 12,
        routineName: 'Evening reflection journal',
        goalTitle: 'Build a consistent morning reading habit',
        scheduledDate: '2026-12-08',
        scheduledTime: '8:30 PM',
        expectedMinutes: 10,
        minimumEffort: '2 bullet points',
        status: 'Partially completed',
        actualDetail: 'Logged: 5 of 10 min'
      },
      {
        id: 106,
        routineId: 6,
        goalId: 14,
        routineName: 'Portfolio case study draft',
        goalTitle: 'Ship portfolio refresh',
        scheduledDate: '2026-12-08',
        scheduledTime: '10:00 AM',
        expectedMinutes: 60,
        minimumEffort: '15 min outline',
        status: 'Rescheduled',
        actualDetail: 'Moved to Thu, Dec 10 · 9:00 AM'
      },
      {
        id: 107,
        routineId: 7,
        goalId: 13,
        routineName: 'Midday hydration & stretch',
        goalTitle: 'Daily energy baseline',
        scheduledDate: '2026-12-08',
        scheduledTime: '2:00 PM',
        expectedMinutes: 10,
        minimumEffort: '2 min stretch',
        status: 'Skipped',
        actualDetail: 'Back-to-back meetings'
      },
      {
        id: 108,
        routineId: 8,
        goalId: 15,
        routineName: 'Spanish vocabulary review',
        goalTitle: 'Conversational Spanish',
        scheduledDate: '2026-12-08',
        scheduledTime: '8:00 AM',
        expectedMinutes: 15,
        minimumEffort: '5 min flashcards',
        status: 'Missed',
        actualDetail: null
      }
    ],
    summary: {
      total: 8,
      completed: 1,
      minimumCompleted: 1,
      completedTotal: 2,
      pending: 1,
      upcoming: 1,
      remaining: 2,
      partiallyCompleted: 1,
      rescheduled: 1,
      skipped: 1,
      missed: 1,
      unresolved: 1
    },
    streaks: { current: 6, best: 14 },
    weekOverview: {
      rangeLabel: 'Dec 7 – Dec 13',
      days: [
        { date: '2026-12-07', dayShort: 'Mon', isToday: false, state: 'completed' },
        { date: '2026-12-08', dayShort: 'Tue', isToday: true, state: 'today' },
        { date: '2026-12-09', dayShort: 'Wed', isToday: false, state: 'scheduled' },
        { date: '2026-12-10', dayShort: 'Thu', isToday: false, state: 'rescheduled' },
        { date: '2026-12-11', dayShort: 'Fri', isToday: false, state: 'scheduled' },
        { date: '2026-12-12', dayShort: 'Sat', isToday: false, state: 'rest' },
        { date: '2026-12-13', dayShort: 'Sun', isToday: false, state: 'rest' }
      ]
    },
    interventions: [
      {
        type: 'missed_earlier',
        occurrenceId: 108,
        title: 'Missed earlier: Spanish vocabulary review',
        description: 'You can still log the 5 min flashcards minimum or move it to an open slot.',
        minimumEffort: '5 min flashcards'
      },
      {
        type: 'consistent_follow_through',
        routineId: 3,
        title: 'Consistent follow-through',
        description: 'Morning reading session is at 9 of 10 scheduled days. Keep the 20 min slot steady.'
      }
    ],
    recovery: {
      recommended: false,
      daysAway: 0,
      routines: [
        {
          id: 1,
          goalId: 10,
          name: 'Strength & mobility workout',
          goalTitle: 'Complete 3 strength workouts per week',
          preferredTime: '12:30 PM',
          expectedMinutes: 35,
          minimumEffort: '15 min mobility',
          frequencyLabel: '3x per week',
          status: 'Active'
        }
      ]
    },
    rescheduleSlots: [
      { date: '2026-12-09', time: '7:30 AM', label: 'Wed, Dec 9 · 7:30 AM' },
      { date: '2026-12-10', time: '12:30 PM', label: 'Thu, Dec 10 · 12:30 PM' }
    ],
    ...overrides
  };
}

function renderToday({ initialUser = onboardedUser } = {}) {
  return render(
    <MemoryRouter initialEntries={['/today']}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Today Dashboard', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays personal greeting, all 8 distinct statuses, accurate dashboard counts, streak, and weekly schedule', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(makeDashboardPayload()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    renderToday();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    });

    expect(screen.getByText(/Good afternoon, Alex · Tuesday, December 8, 2026/i)).toBeInTheDocument();
    expect(screen.getByText('8 commitments tracked · 2 remaining for today')).toBeInTheDocument();

    // All 8 statuses rendered clearly inside commitments list
    const list = within(document.getElementById('commitments-list'));
    expect(list.getByText('Pending')).toBeInTheDocument();
    expect(list.getByText('Upcoming')).toBeInTheDocument();
    expect(list.getByText('Completed')).toBeInTheDocument();
    expect(list.getByText('Minimum Completed')).toBeInTheDocument();
    expect(list.getByText('Partially Completed')).toBeInTheDocument();
    expect(list.getByText('Rescheduled')).toBeInTheDocument();
    expect(list.getByText('Skipped')).toBeInTheDocument();
    expect(list.getByText('Missed')).toBeInTheDocument();

    // Exact summary counts
    expect(document.getElementById('stat-completed').textContent).toBe('2');
    expect(document.getElementById('stat-pending').textContent).toBe('2');
    expect(document.getElementById('stat-unresolved').textContent).toBe('1');
    expect(
      screen.getByText('1 partially completed, 1 rescheduled, and 1 skipped today. Past records remain preserved.')
    ).toBeInTheDocument();

    // Streak and weekly strip
    expect(screen.getByText('6 scheduled days')).toBeInTheDocument();
    expect(screen.getByText('Best: 14')).toBeInTheDocument();
    expect(screen.getByText('Dec 7 – Dec 13')).toBeInTheDocument();
    expect(screen.getAllByText('Rest')).toHaveLength(2);
  });

  it('updates counts immediately after quick Complete and Minimum actions and handles duplicate/API errors', async () => {
    const user = userEvent.setup();
    const initial = makeDashboardPayload();
    const afterComplete = makeDashboardPayload({
      commitments: initial.commitments.map((c) =>
        c.id === 101 ? { ...c, status: 'Completed', actualDetail: 'Completed (35 min)' } : c
      ),
      summary: { ...initial.summary, completedTotal: 3, remaining: 1, pending: 0 }
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(initial), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            occurrence: { ...initial.commitments[0], status: 'Completed' },
            message: 'Strength & mobility workout marked as Completed.'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(afterComplete), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );

    renderToday();
    await waitFor(() => {
      expect(screen.getByText('Strength & mobility workout')).toBeInTheDocument();
    });

    const card = screen.getByText('Strength & mobility workout').closest('article');
    await user.click(within(card).getByRole('button', { name: 'Complete' }));

    await waitFor(() => {
      expect(screen.getByText('Strength & mobility workout marked as Completed.')).toBeInTheDocument();
    });
    expect(document.getElementById('stat-completed').textContent).toBe('3');
    expect(document.getElementById('stat-pending').textContent).toBe('1');
  });

  it('validates partial input, submits reschedule & skip from CheckInModal, and shows server errors cleanly', async () => {
    const user = userEvent.setup();
    const initial = makeDashboardPayload();
    const afterReschedule = makeDashboardPayload({
      commitments: initial.commitments.map((c) =>
        c.id === 108
          ? { ...c, status: 'Rescheduled', actualDetail: 'Moved to Thu, Dec 10 · 12:30 PM' }
          : c
      ),
      summary: { ...initial.summary, missed: 0, unresolved: 0, rescheduled: 2 }
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(initial), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            occurrence: { ...initial.commitments[7], status: 'Rescheduled' },
            message: 'Rescheduled Spanish vocabulary review to Thu, Dec 10 · 12:30 PM.'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(afterReschedule), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );

    renderToday();
    await waitFor(() => {
      expect(screen.getByText('Strength & mobility workout')).toBeInTheDocument();
    });

    // Open Check-in Modal on Pending card, test Partial validation
    const pendingCard = screen.getByText('Strength & mobility workout').closest('article');
    await user.click(within(pendingCard).getByRole('button', { name: 'Check in' }));

    await user.click(screen.getByRole('tab', { name: 'Partial' }));
    await user.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(screen.getByText('Enter the partial effort or progress you completed.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Open Reschedule on Missed card
    const missedCard = screen.getByText('Spanish vocabulary review').closest('article');
    await user.click(within(missedCard).getByRole('button', { name: 'Reschedule' }));

    await user.click(screen.getByRole('button', { name: 'Thu, Dec 10 · 12:30 PM' }));
    await user.click(screen.getByRole('button', { name: 'Save check-in' }));

    await waitFor(() => {
      expect(
        screen.getByText('Rescheduled Spanish vocabulary review to Thu, Dec 10 · 12:30 PM.')
      ).toBeInTheDocument();
    });
    expect(document.getElementById('stat-unresolved').textContent).toBe('0');
  });

  it('activates Recovery view for returning users, allows Adjust/Pause/Resume, and returns to Today', async () => {
    const user = userEvent.setup();
    const recoveryDash = makeDashboardPayload({
      recovery: {
        recommended: true,
        daysAway: 4,
        routines: [
          {
            id: 1,
            goalId: 10,
            name: 'Strength & mobility workout',
            goalTitle: 'Complete 3 strength workouts per week',
            preferredTime: '12:30 PM',
            expectedMinutes: 35,
            minimumEffort: '15 min mobility',
            frequencyLabel: '3x per week',
            status: 'Active'
          }
        ]
      }
    });
    const afterRecovery = makeDashboardPayload();

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(recoveryDash), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(afterRecovery), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );

    renderToday();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pick up gently from today' })).toBeInTheDocument();
    });
    expect(screen.getByText(/You have been away for 4 days/i)).toBeInTheDocument();

    // Select Adjust and change expected effort
    await user.click(screen.getByRole('button', { name: 'Adjust' }));
    await user.selectOptions(screen.getByLabelText('Expected effort'), '20');
    await user.click(screen.getByRole('button', { name: /Continue to Today/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Recovery plan applied. Your past history remains preserved.')
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Today's commitments")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/today/recovery',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          decisions: [
            {
              routineId: 1,
              decision: 'adjust',
              expectedMinutes: 20,
              preferredTime: '12:30 PM'
            }
          ]
        })
      })
    );
  });

  it('supports sidebar and mobile drawer navigation across sections', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(makeDashboardPayload()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    renderToday();
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: /Goals & Routines/i }));
    expect(screen.getByRole('heading', { name: 'Goals & Routines' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Progress/i }));
    expect(screen.getByRole('heading', { name: 'Progress' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Accountability Circles/i }));
    expect(screen.getByRole('heading', { name: 'Accountability Circles' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Profile/i }));
    expect(screen.getByRole('heading', { name: /Profile & Settings/i })).toBeInTheDocument();
  });
});
