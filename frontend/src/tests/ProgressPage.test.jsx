import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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

function makeProgressPayload(overrides = {}) {
  return {
    rangeDays: 7,
    startDate: '2026-12-02',
    endDate: '2026-12-08',
    today: '2026-12-08',
    weekStartDate: '2026-12-07',
    filters: {
      goalId: 'all',
      routineId: 'all',
      goals: [
        { id: 10, title: 'Build a consistent morning reading habit', status: 'Active', category: 'Personal Development' },
        { id: 11, title: 'Finish cloud architecture certification', status: 'Active', category: 'Career' }
      ],
      routines: [
        { id: 100, goalId: 10, name: 'Morning reading session', status: 'Active', allowsMinimum: true },
        { id: 101, goalId: 11, name: 'AWS study block', status: 'Active', allowsMinimum: false }
      ]
    },
    summary: {
      totalScheduled: 10,
      completed: 3,
      minimumCompleted: 2,
      qualifyingMinimumCompleted: 1,
      nonQualifyingMinimumCompleted: 1,
      partiallyCompleted: 1,
      skipped: 1,
      missed: 1,
      rescheduled: 2,
      pending: 0,
      upcoming: 0,
      eligible: 8,
      qualifyingTotal: 4,
      adherencePct: 50,
      formula:
        'Calculated as (Fully completed + Qualifying minimum-version completed) ÷ Eligible scheduled commitments. Rest days, unlogged upcoming items, and rescheduled commitments are excluded.'
    },
    streaks: {
      current: 2,
      best: 6,
      active: true,
      currentWindow: { startDate: '2026-12-07', endDate: '2026-12-08' },
      bestWindow: { startDate: '2026-11-18', endDate: '2026-11-24' },
      milestoneReached: null,
      nextMilestone: 'Next: 3-day momentum',
      explanation:
        'Streaks count scheduled days only. Rest days and paused routines never break consistency, rescheduled items are not completions, and minimum-version completions count only when allowed by the routine.'
    },
    dailyHistory: [
      {
        date: '2026-12-02',
        weekdayShort: 'Wed',
        dayNum: '2',
        label: 'Wed, Dec 2',
        isToday: false,
        isRestDay: false,
        dayState: 'completed',
        counts: { completed: 1, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 0, missed: 0, rescheduled: 0, total: 1 },
        records: [
          {
            id: 10,
            routineId: 100,
            goalId: 10,
            routineName: 'Morning reading session',
            goalTitle: 'Build a consistent morning reading habit',
            status: 'Completed',
            minimumAllowed: true,
            minimumQualifies: true,
            effortLabel: 'Completed (20 min)'
          }
        ]
      },
      {
        date: '2026-12-03',
        weekdayShort: 'Thu',
        dayNum: '3',
        label: 'Thu, Dec 3',
        isToday: false,
        isRestDay: false,
        dayState: 'partial',
        counts: { completed: 0, minimumCompleted: 1, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 0, missed: 0, rescheduled: 0, total: 1 },
        records: [
          {
            id: 12,
            routineId: 101,
            goalId: 11,
            routineName: 'AWS study block',
            goalTitle: 'Finish cloud architecture certification',
            status: 'Minimum completed',
            minimumAllowed: false,
            minimumQualifies: false,
            effortLabel: 'Logged quick notes'
          }
        ]
      },
      {
        date: '2026-12-04',
        weekdayShort: 'Fri',
        dayNum: '4',
        label: 'Fri, Dec 4',
        isToday: false,
        isRestDay: false,
        dayState: 'missed',
        counts: { completed: 0, minimumCompleted: 1, qualifyingMinimumCompleted: 1, partiallyCompleted: 0, skipped: 0, missed: 1, rescheduled: 0, total: 2 },
        records: []
      },
      {
        date: '2026-12-05',
        weekdayShort: 'Sat',
        dayNum: '5',
        label: 'Sat, Dec 5 (Rest day)',
        isToday: false,
        isRestDay: true,
        dayState: 'rest',
        counts: { completed: 0, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 0, missed: 0, rescheduled: 0, total: 0 },
        records: []
      },
      {
        date: '2026-12-06',
        weekdayShort: 'Sun',
        dayNum: '6',
        label: 'Sun, Dec 6',
        isToday: false,
        isRestDay: false,
        dayState: 'skipped',
        counts: { completed: 0, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 1, missed: 0, rescheduled: 0, total: 1 },
        records: [
          {
            id: 15,
            routineId: 101,
            goalId: 11,
            routineName: 'AWS study block',
            goalTitle: 'Finish cloud architecture certification',
            status: 'Skipped',
            minimumAllowed: false,
            minimumQualifies: false,
            effortLabel: 'Traveling'
          }
        ]
      },
      {
        date: '2026-12-07',
        weekdayShort: 'Mon',
        dayNum: '7',
        label: 'Mon, Dec 7',
        isToday: false,
        isRestDay: false,
        dayState: 'completed',
        counts: { completed: 1, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 0, missed: 0, rescheduled: 1, total: 2 },
        records: []
      },
      {
        date: '2026-12-08',
        weekdayShort: 'Tue',
        dayNum: '8',
        label: 'Tue, Dec 8 (Today)',
        isToday: true,
        isRestDay: false,
        dayState: 'partial',
        counts: { completed: 1, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 1, skipped: 0, missed: 0, rescheduled: 1, total: 3 },
        records: [
          {
            id: 18,
            routineId: 100,
            goalId: 10,
            routineName: 'Morning reading session',
            goalTitle: 'Build a consistent morning reading habit',
            status: 'Completed',
            minimumAllowed: true,
            minimumQualifies: true,
            effortLabel: 'Completed (20 min)'
          },
          {
            id: 19,
            routineId: 101,
            goalId: 11,
            routineName: 'AWS study block',
            goalTitle: 'Finish cloud architecture certification',
            status: 'Partially completed',
            minimumAllowed: false,
            minimumQualifies: false,
            effortLabel: 'Logged: 15 of 45 min'
          }
        ]
      }
    ],
    goalProgress: [
      {
        goalId: 10,
        title: 'Build a consistent morning reading habit',
        status: 'Active',
        routineAdherencePct: 100,
        qualifyingCompletions: 4,
        eligibleCount: 4,
        outcome: {
          hasTarget: true,
          summary: '2 books finished',
          current: 2,
          target: 5,
          unit: 'books',
          pct: 40,
          label: '2 books finished (2 of 5 books)'
        },
        routines: [
          { routineId: 100, name: 'Morning reading session', allowsMinimum: true, adherencePct: 100, qualifyingCompletions: 4, eligibleCount: 4 }
        ]
      },
      {
        goalId: 11,
        title: 'Finish cloud architecture certification',
        status: 'Active',
        routineAdherencePct: 0,
        qualifyingCompletions: 0,
        eligibleCount: 4,
        outcome: {
          hasTarget: false,
          summary: null,
          current: 0,
          target: null,
          unit: null,
          pct: null,
          label: 'No outcome milestone recorded yet'
        },
        routines: [
          { routineId: 101, name: 'AWS study block', allowsMinimum: false, adherencePct: 0, qualifyingCompletions: 0, eligibleCount: 4 }
        ]
      }
    ],
    insights: [
      {
        id: 'most-consistent',
        icon: 'verified',
        tone: 'success',
        title: 'Most consistent routine',
        description: 'Morning reading session was completed 4 of 4 scheduled commitments (100%).',
        ctaTo: null
      },
      {
        id: 'frequently-postponed',
        icon: 'event_repeat',
        tone: 'primary',
        title: 'Frequently postponed',
        description: 'AWS study block was rescheduled 2 times at 10:00 AM.',
        ctaTo: '/goals-routines'
      }
    ],
    reflection: {
      weekStartDate: '2026-12-07',
      wentWell: '',
      barriers: '',
      scheduleRealistic: '',
      nextWeekChange: '',
      updatedAt: null
    },
    ...overrides
  };
}

function renderProgress({ initialUser = onboardedUser } = {}) {
  return render(
    <MemoryRouter initialEntries={['/progress']}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Progress Screen', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays separated activity counts, adherence explanation, goal outcomes vs routine adherence, rest-day history, and non-qualifying min notice', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(makeProgressPayload()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    renderProgress();

    await waitFor(() => {
      expect(document.getElementById('adherence-pct')).toHaveTextContent('50%');
    });

    expect(document.getElementById('m-scheduled-pill')).toHaveTextContent('10 scheduled commitments');
    expect(document.getElementById('m-completed')).toHaveTextContent('3');
    expect(document.getElementById('m-minimum')).toHaveTextContent('2');
    expect(document.getElementById('m-partial')).toHaveTextContent('1');
    expect(document.getElementById('m-skipped')).toHaveTextContent('1');
    expect(document.getElementById('m-missed')).toHaveTextContent('1');
    expect(document.getElementById('m-rescheduled')).toHaveTextContent('2');

    expect(
      screen.getByText(/4 completed \(3 full \+ 1 minimum\) of 8 eligible scheduled commitments/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Minimum completed on routines without minimum fallback enabled/i)
    ).toBeInTheDocument();

    // Goal outcome kept separate from routine adherence
    expect(screen.getByText(/Routine adherence: 100% \(4\/4\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Actual goal outcome: 2 books finished \(2 of 5 books\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Outcome progress: 40%/i)).toBeInTheDocument();

    // Streaks
    expect(document.getElementById('streak-current')).toHaveTextContent('2 days');
    expect(document.getElementById('streak-best')).toHaveTextContent('6 days');

    // Click Saturday Rest day in Activity History tabs
    await user.click(screen.getByRole('tab', { name: /Sat/i }));
    expect(document.getElementById('selected-date-heading')).toHaveTextContent('Sat, Dec 5 (Rest day)');
    expect(screen.getByText('Scheduled rest day — no commitments due.')).toBeInTheDocument();

    // Click Thursday to inspect disallowed Minimum completed record
    await user.click(screen.getByRole('tab', { name: /Thu/i }));
    expect(
      screen.getByText(/Minimum fallback is not enabled for this routine — excluded from adherence & streak credit/i)
    ).toBeInTheDocument();
  }, 15000);

  it('supports date range, goal, and routine filters plus 14-day history window navigation', async () => {
    const user = userEvent.setup();
    const initial = makeProgressPayload();

    const fourteenDaysHistory = [];
    for (let d = 25; d <= 30; d += 1) {
      fourteenDaysHistory.push({
        date: `2026-11-${d}`,
        weekdayShort: 'Wed',
        dayNum: String(d),
        label: `Nov ${d}`,
        isToday: false,
        isRestDay: true,
        dayState: 'rest',
        counts: { completed: 0, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 0, missed: 0, rescheduled: 0, total: 0 },
        records: []
      });
    }
    const dec1Day = {
      date: '2026-12-01',
      weekdayShort: 'Tue',
      dayNum: '1',
      label: 'Tue, Dec 1',
      isToday: false,
      isRestDay: true,
      dayState: 'rest',
      counts: { completed: 0, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 0, missed: 0, rescheduled: 0, total: 0 },
      records: []
    };
    const filtered14 = makeProgressPayload({
      rangeDays: 14,
      startDate: '2026-11-25',
      dailyHistory: [...fourteenDaysHistory, dec1Day, ...initial.dailyHistory]
    });

    const filteredGoal10 = makeProgressPayload({
      rangeDays: 14,
      filters: {
        ...initial.filters,
        goalId: 10,
        routineId: 'all',
        routines: [initial.filters.routines[0]]
      },
      summary: {
        ...initial.summary,
        totalScheduled: 4,
        completed: 3,
        minimumCompleted: 1,
        qualifyingMinimumCompleted: 1,
        nonQualifyingMinimumCompleted: 0,
        partiallyCompleted: 0,
        skipped: 0,
        missed: 0,
        rescheduled: 0,
        eligible: 4,
        qualifyingTotal: 4,
        adherencePct: 100
      }
    });

    const filtered30 = makeProgressPayload({
      ...filteredGoal10,
      rangeDays: 30,
      dailyHistory: [
        {
          date: '2026-11-24',
          weekdayShort: 'Tue',
          dayNum: '24',
          label: 'Tue, Nov 24',
          isToday: false,
          isRestDay: false,
          dayState: 'completed',
          counts: { completed: 1, minimumCompleted: 0, qualifyingMinimumCompleted: 0, partiallyCompleted: 0, skipped: 0, missed: 0, rescheduled: 0, total: 1 },
          records: []
        },
        ...filteredGoal10.dailyHistory
      ]
    });

    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(initial), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(filtered14), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(filteredGoal10), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(filteredGoal10), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(filtered30), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderProgress();
    await waitFor(() => {
      expect(document.getElementById('date-range-select')).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText('Date range'), '14');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Previous 7 days' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Previous 7 days' }));
    expect(document.getElementById('selected-date-heading')).toHaveTextContent('Tue, Dec 1');

    await user.click(screen.getByRole('button', { name: 'Next 7 days' }));
    expect(document.getElementById('selected-date-heading')).toHaveTextContent('Tue, Dec 8 (Today)');

    await user.selectOptions(screen.getByLabelText('Filter by goal'), '10');
    await waitFor(() => {
      expect(document.getElementById('adherence-pct')).toHaveTextContent('100%');
    });

    await user.selectOptions(screen.getByLabelText('Filter by routine'), '100');
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/progress?range=14&goalId=10&routineId=100',
      expect.objectContaining({ method: 'GET' })
    );

    // Streak history jump switches range to 30 when personal best falls outside 14-day window
    await user.click(screen.getByRole('button', { name: /Jump to 2026-11-24/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/progress?range=30&goalId=10&routineId=100',
        expect.objectContaining({ method: 'GET' })
      );
      expect(document.getElementById('selected-date-heading')).toHaveTextContent('Tue, Nov 24');
    });
  }, 15000);

  it('validates empty reflection, persists weekly reflection, and handles empty/error states gracefully', async () => {
    const user = userEvent.setup();
    const emptyProgress = makeProgressPayload({
      summary: {
        totalScheduled: 0,
        completed: 0,
        minimumCompleted: 0,
        qualifyingMinimumCompleted: 0,
        nonQualifyingMinimumCompleted: 0,
        partiallyCompleted: 0,
        skipped: 0,
        missed: 0,
        rescheduled: 0,
        eligible: 0,
        qualifyingTotal: 0,
        adherencePct: 0,
        formula:
          'Calculated as (Fully completed + Qualifying minimum-version completed) ÷ Eligible scheduled commitments.'
      },
      streaks: { current: 0, best: 0, active: false, currentWindow: null, bestWindow: null, milestoneReached: null, nextMilestone: 'Next: 3-day momentum', explanation: 'Streaks count scheduled days only.' },
      goalProgress: [],
      insights: [],
      dailyHistory: []
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Progress store offline' } }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(emptyProgress), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            reflection: {
              weekStartDate: '2026-12-07',
              wentWell: 'Started mornings cleanly',
              barriers: '',
              scheduleRealistic: 'Yes',
              nextWeekChange: '',
              updatedAt: '2026-12-08T13:05:00Z'
            },
            message: 'Reflection saved for this week.'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    renderProgress();
    await waitFor(() => {
      expect(screen.getByText('Progress store offline')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(document.getElementById('adherence-pct')).toHaveTextContent('0%');
    });

    expect(screen.getByText(/No scheduled commitments logged in this period yet/i)).toBeInTheDocument();
    expect(screen.getByText(/Log at least two check-ins across your scheduled routines/i)).toBeInTheDocument();

    // Blank submit validation
    await user.click(screen.getByRole('button', { name: 'Save reflection' }));
    expect(screen.getByText('Enter at least one reflection note before saving.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('What went well?'), 'Started mornings cleanly');
    await user.type(screen.getByLabelText('Was my schedule realistic?'), 'Yes');
    await user.click(screen.getByRole('button', { name: 'Save reflection' }));

    await waitFor(() => {
      expect(screen.getByText('Reflection saved for this week.')).toBeInTheDocument();
    });
  }, 15000);
});
