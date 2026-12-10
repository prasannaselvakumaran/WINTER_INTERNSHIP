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

function makeGoalsPayload() {
  return {
    goals: [
      {
        id: 10,
        userId: 1,
        title: 'Build a consistent morning reading habit',
        description: 'Read non-fiction before work.',
        category: 'Personal Development',
        priority: 'Medium',
        targetDate: null,
        status: 'Active',
        progress: 80,
        adherencePct: 80,
        completedCount: 4,
        eligibleCount: 5,
        weeklySessions: 5,
        weeklyMinutes: 100,
        routines: [
          {
            id: 100,
            goalId: 10,
            name: 'Morning reading session',
            scheduleType: 'fixed',
            scheduledDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
            weeklyTarget: 5,
            preferredTime: '7:30 AM',
            expectedMinutes: 20,
            minimumEffort: '5 min / 2 pages',
            reminderSetting: '15 min before',
            status: 'Active'
          }
        ],
        history: [
          {
            id: 'occ-1',
            date: '2026-12-08',
            routineName: 'Morning reading session',
            status: 'Completed',
            detail: 'Completed (20 min)'
          }
        ]
      },
      {
        id: 11,
        userId: 1,
        title: 'Finish cloud architecture certification',
        description: 'Complete exam prep modules.',
        category: 'Career',
        priority: 'High',
        targetDate: '2027-04-15',
        status: 'Paused',
        progress: 50,
        adherencePct: 50,
        completedCount: 1,
        eligibleCount: 2,
        weeklySessions: 0,
        weeklyMinutes: 0,
        routines: [
          {
            id: 101,
            goalId: 11,
            name: 'AWS study block',
            scheduleType: 'flexible',
            scheduledDays: [],
            weeklyTarget: 3,
            preferredTime: '5:30 PM',
            expectedMinutes: 45,
            minimumEffort: '15 min flashcards',
            reminderSetting: '15 min before',
            status: 'Paused'
          }
        ],
        history: []
      }
    ]
  };
}

function renderGoalsRoutines({ initialUser = onboardedUser } = {}) {
  return render(
    <MemoryRouter initialEntries={['/goals-routines']}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Goals & Routines Screen', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays Active and Paused goals, switches details, filters status, and shows empty Archived state', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(makeGoalsPayload()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    renderGoalsRoutines();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Goals & Routines' })).toBeInTheDocument();
    });

    // Selected goal detail displays routines, schedule grid, and preserved history
    expect(
      screen.getByRole('heading', { name: 'Build a consistent morning reading habit', level: 2 })
    ).toBeInTheDocument();
    expect(screen.getByText(/2026-12-08 · Morning reading session · Completed/i)).toBeInTheDocument();
    expect(screen.getByText(/Adherence: 80% \(4 of 5 check-ins\)/i)).toBeInTheDocument();

    // Switch to Paused goal
    await user.click(
      screen.getByRole('button', { name: /Finish cloud architecture certification/i })
    );
    expect(
      screen.getByRole('heading', { name: 'Finish cloud architecture certification', level: 2 })
    ).toBeInTheDocument();
    expect(screen.getByText(/3x \/ week \(Flexible\)/i)).toBeInTheDocument();

    // Filter Archived -> empty state
    await user.click(screen.getByRole('button', { name: 'Archived' }));
    expect(screen.getByText('No goals in this view')).toBeInTheDocument();
  });

  it('creates, edits, pauses, and archives a goal through the API', async () => {
    const user = userEvent.setup();
    const initial = makeGoalsPayload();
    const newGoal = {
      id: 12,
      userId: 1,
      title: 'Run a 5K',
      description: 'Train safely',
      category: 'Fitness',
      priority: 'High',
      targetDate: null,
      status: 'Active',
      progress: 0,
      adherencePct: 0,
      completedCount: 0,
      eligibleCount: 0,
      weeklySessions: 0,
      weeklyMinutes: 0,
      routines: [],
      history: []
    };

    const editedGoal = { ...newGoal, title: 'Run a 5K Race', priority: 'Medium' };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(initial), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ goal: newGoal }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ goals: [newGoal, ...initial.goals] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ goal: editedGoal }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ goals: [editedGoal, ...initial.goals] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ goal: { ...editedGoal, status: 'Paused' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ goals: [{ ...editedGoal, status: 'Paused' }, ...initial.goals] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ goal: { ...editedGoal, status: 'Archived' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ goals: [{ ...editedGoal, status: 'Archived' }, ...initial.goals] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    renderGoalsRoutines();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Create Goal/i })).toBeInTheDocument();
    });

    // Open Create Goal modal, test validation
    await user.click(screen.getByRole('button', { name: /Create Goal/i }));
    await user.click(screen.getByRole('button', { name: 'Save goal' }));
    expect(screen.getByText('Enter a title for your goal.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Goal title'), 'Run a 5K');
    await user.selectOptions(screen.getByLabelText('Category'), 'Fitness');
    await user.selectOptions(screen.getByLabelText('Priority'), 'High');
    await user.type(screen.getByLabelText('Short description'), 'Train safely');
    await user.click(screen.getByRole('button', { name: 'Save goal' }));

    await waitFor(() => {
      expect(screen.getByText('Created goal "Run a 5K".')).toBeInTheDocument();
    });

    // Edit the new goal
    await user.click(screen.getByRole('button', { name: 'Edit goal' }));
    const titleInput = screen.getByLabelText('Goal title');
    await user.clear(titleInput);
    await user.type(titleInput, 'Run a 5K Race');
    await user.selectOptions(screen.getByLabelText('Priority'), 'Medium');
    await user.click(screen.getByRole('button', { name: 'Save goal' }));

    await waitFor(() => {
      expect(screen.getByText('Updated goal "Run a 5K Race".')).toBeInTheDocument();
    });

    // Pause the edited goal
    const newGoalCard = screen
      .getByRole('heading', { name: 'Run a 5K Race', level: 3 })
      .closest('article');
    await user.click(within(newGoalCard).getByRole('button', { name: 'Pause' }));

    await waitFor(() => {
      expect(
        screen.getByText(/Paused "Run a 5K Race". Future occurrences stopped/i)
      ).toBeInTheDocument();
    });

    // Archive the goal via confirmation modal
    const updatedCard = screen
      .getByRole('heading', { name: 'Run a 5K Race', level: 3 })
      .closest('article');
    await user.click(within(updatedCard).getByRole('button', { name: 'Archive' }));
    const archiveDialog = screen.getByRole('dialog');
    expect(
      within(archiveDialog).getByRole('heading', { name: /Archive [“"]Run a 5K Race[”"]\?/i })
    ).toBeInTheDocument();
    await user.click(within(archiveDialog).getByRole('button', { name: 'Archive' }));

    await waitFor(() => {
      expect(
        screen.getByText('Archived "Run a 5K Race". Past activity records remain preserved.')
      ).toBeInTheDocument();
    });
  }, 15000);

  it('creates and edits routines with live weekly workload calculation and pauses/resumes/archives routines', async () => {
    const user = userEvent.setup();
    const initial = makeGoalsPayload();
    const addedRoutine = {
      id: 105,
      goalId: 10,
      name: 'Evening summary',
      scheduleType: 'flexible',
      scheduledDays: [],
      weeklyTarget: 4,
      preferredTime: '8:30 PM',
      expectedMinutes: 30,
      minimumEffort: '5 min notes',
      reminderSetting: '15 min before',
      status: 'Active'
    };

    const editedRoutine = {
      ...addedRoutine,
      scheduleType: 'fixed',
      scheduledDays: ['Tue', 'Thu'],
      weeklyTarget: 2
    };

    const withAdded = {
      goals: [
        {
          ...initial.goals[0],
          routines: [...initial.goals[0].routines, addedRoutine]
        },
        initial.goals[1]
      ]
    };

    const withEdited = {
      goals: [
        {
          ...initial.goals[0],
          routines: [initial.goals[0].routines[0], editedRoutine]
        },
        initial.goals[1]
      ]
    };

    const withPaused = {
      goals: [
        {
          ...initial.goals[0],
          routines: [initial.goals[0].routines[0], { ...editedRoutine, status: 'Paused' }]
        },
        initial.goals[1]
      ]
    };

    const withResumed = {
      goals: [
        {
          ...initial.goals[0],
          routines: [initial.goals[0].routines[0], { ...editedRoutine, status: 'Active' }]
        },
        initial.goals[1]
      ]
    };

    const withArchived = {
      goals: [
        {
          ...initial.goals[0],
          routines: [initial.goals[0].routines[0], { ...editedRoutine, status: 'Archived' }]
        },
        initial.goals[1]
      ]
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(initial), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ routine: addedRoutine }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(withAdded), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ routine: editedRoutine }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(withEdited), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ routine: { ...editedRoutine, status: 'Paused' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(withPaused), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ routine: { ...editedRoutine, status: 'Active' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(withResumed), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ routine: { ...editedRoutine, status: 'Archived' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(withArchived), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );

    renderGoalsRoutines();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Add routine/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Add routine/i }));
    await user.type(screen.getByLabelText('Routine name'), 'Evening summary');

    // Switch to flexible weekly target and select 4x/week + 30 min -> checks weekly workload = 120 min
    await user.click(screen.getByRole('button', { name: 'Flexible weekly target' }));
    await user.selectOptions(screen.getByLabelText('Weekly target (any days)'), '4');
    await user.selectOptions(screen.getByLabelText('Expected effort'), '30');
    expect(
      screen.getByText(/Weekly workload: 4 sessions · 120 min total/i)
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Preferred time'));
    await user.type(screen.getByLabelText('Preferred time'), '8:30 PM');
    await user.type(screen.getByLabelText('Minimum acceptable effort'), '5 min notes');
    await user.click(screen.getByRole('button', { name: /Confirm & save/i }));

    await waitFor(() => {
      expect(screen.getByText('Added routine "Evening summary".')).toBeInTheDocument();
    });

    // Edit the routine to fixed weekdays (Tue, Thu -> 60 min/wk)
    let routineRow = screen.getByText('Evening summary').closest('div').parentElement.parentElement;
    await user.click(within(routineRow).getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Specific weekdays' }));
    for (const day of ['Mon', 'Wed', 'Fri']) {
      await user.click(screen.getByRole('button', { name: day }));
    }
    for (const day of ['Tue', 'Thu']) {
      await user.click(screen.getByRole('button', { name: day }));
    }
    expect(screen.getByText(/2x \/ week \(auto-calculated\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Weekly workload: 2 sessions · 60 min total/i)
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Confirm & save/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Updated routine "Evening summary". Past activity records remain preserved.')
      ).toBeInTheDocument();
    });

    // Pause, resume, and archive the routine
    routineRow = screen.getByText('Evening summary').closest('div').parentElement.parentElement;
    await user.click(within(routineRow).getByRole('button', { name: 'Pause' }));

    await waitFor(() => {
      expect(
        screen.getByText(/Paused "Evening summary". Future occurrences stopped without deleting history/i)
      ).toBeInTheDocument();
    });

    routineRow = screen.getByText('Evening summary').closest('div').parentElement.parentElement;
    await user.click(within(routineRow).getByRole('button', { name: 'Resume' }));

    await waitFor(() => {
      expect(screen.getByText('Resumed "Evening summary".')).toBeInTheDocument();
    });

    routineRow = screen.getByText('Evening summary').closest('div').parentElement.parentElement;
    await user.click(within(routineRow).getByRole('button', { name: 'Archive' }));

    await waitFor(() => {
      expect(
        screen.getByText('Archived "Evening summary". Historical check-ins remain preserved.')
      ).toBeInTheDocument();
    });
  }, 15000);

  it('prevents contradictory fixed schedule with 0 weekdays selected', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(makeGoalsPayload()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    renderGoalsRoutines();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Add routine/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Add routine/i }));
    await user.type(screen.getByLabelText('Routine name'), 'Zero day routine');
    await user.type(screen.getByLabelText('Minimum acceptable effort'), '5 min');

    for (const day of ['Mon', 'Wed', 'Fri']) {
      await user.click(screen.getByRole('button', { name: day }));
    }
    expect(screen.getByText(/0x \/ week \(auto-calculated\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirm & save/i }));
    expect(screen.getByText('Select at least one weekday for a fixed schedule.')).toBeInTheDocument();
  }, 15000);

  it('displays server load errors with retry and preserves goal modal input when save fails', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'INTERNAL_ERROR', message: 'Workspace database timeout' }
          }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(makeGoalsPayload()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'INTERNAL_ERROR', message: 'Unable to save goal right now' }
          }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
          }
        )
      );

    renderGoalsRoutines();
    await waitFor(() => {
      expect(screen.getByText('Workspace database timeout')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Create Goal/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Create Goal/i }));
    await user.type(screen.getByLabelText('Goal title'), 'Draft Goal Title');
    await user.click(screen.getByRole('button', { name: 'Save goal' }));

    await waitFor(() => {
      expect(screen.getByText('Unable to save goal right now')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Goal title')).toHaveValue('Draft Goal Title');
  });
});
