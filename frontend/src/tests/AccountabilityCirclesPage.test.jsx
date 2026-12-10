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

function makeCirclesPayload(overrides = {}) {
  return {
    circles: [
      {
        id: 10,
        name: 'Morning Deep Work Group',
        objective: '3 focused morning sessions per week',
        purpose: 'Protecting focused blocks before meetings.',
        inviteCode: 'GS-4829-DEEP',
        challengeTitle: 'December Consistency Sprint',
        challengeRules: 'Rule: Complete 3 morning sessions weekly.',
        challengeStartDate: '2026-12-01',
        challengeEndDate: '2026-12-21',
        milestones: [],
        viewerRole: 'CREATOR',
        status: 'Participating',
        memberCount: 2,
        recentSummary: 'Maya Chen: Completed Morning reading',
        viewerPrivacy: {
          shareRoutineStatus: false,
          shareGoalTitle: false,
          linkedRoutineIds: []
        },
        sharedProgressSummary: {
          sharingMembersCount: 1,
          sharedCheckinsCount: 1,
          qualifyingCheckinsCount: 1
        },
        members: [
          {
            membershipId: 1,
            userId: 1,
            fullName: 'Alex Rivera',
            role: 'CREATOR',
            isSelf: true,
            isPartner: false,
            shareRoutineStatus: false,
            shareGoalTitle: false,
            sharedRoutineCount: 0,
            summaryNote: 'Private mode (not sharing routines) · Creator',
            permittedCheckins: []
          },
          {
            membershipId: 2,
            userId: 2,
            fullName: 'Maya Chen',
            role: 'MEMBER',
            isSelf: false,
            isPartner: true,
            shareRoutineStatus: true,
            shareGoalTitle: false,
            sharedRoutineCount: 1,
            summaryNote: 'Sharing 1 routine',
            permittedCheckins: [
              {
                occurrenceId: 90,
                routineId: 200,
                routineName: 'Deep focus writing',
                goalTitle: null,
                scheduledDate: '2026-12-08',
                status: 'Completed'
              }
            ]
          }
        ],
        pendingSentInvitations: [],
        timeline: [
          {
            id: 1,
            userId: 2,
            authorName: 'Maya Chen',
            type: 'status_share',
            content: 'Finished chapter 4 draft.',
            createdAt: '2026-12-08T10:00:00Z'
          }
        ]
      }
    ],
    pendingInvitations: [
      {
        id: 55,
        circleId: 11,
        circleName: 'Cloud Study Cohort',
        circleObjective: '3 study blocks per week',
        inviterName: 'Elena Rostova',
        memberCount: 3,
        createdAt: '2026-12-08T09:00:00Z'
      }
    ],
    partner: {
      userId: 2,
      fullName: 'Maya Chen',
      circleId: 10,
      circleName: 'Morning Deep Work Group',
      status: 'Active',
      sharingEnabled: true,
      sharedCommitments: ['Deep focus writing (3x/wk)'],
      recentCheckins: [
        {
          occurrenceId: 90,
          routineName: 'Deep focus writing',
          status: 'Completed',
          scheduledDate: '2026-12-08'
        }
      ]
    },
    userRoutines: [
      {
        id: 100,
        goalId: 10,
        name: 'Morning reading session',
        goalTitle: 'Personal reading habit',
        weeklyTarget: 5,
        status: 'Active'
      }
    ],
    ...overrides
  };
}

function renderCircles({ initialUser = onboardedUser } = {}) {
  return render(
    <MemoryRouter initialEntries={['/accountability-circles']}>
      <AuthProvider initialUser={initialUser}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoalSync Accountability Circles Screen', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays circles, partner check-ins, and handles invitation acceptance, voluntary sharing, and partner encouragement', async () => {
    const user = userEvent.setup();
    const initial = makeCirclesPayload();
    const joinedCircle = {
      ...initial.circles[0],
      id: 11,
      name: 'Cloud Study Cohort',
      viewerRole: 'MEMBER',
      objective: '3 study blocks per week'
    };
    const afterAccept = makeCirclesPayload({
      circles: [...initial.circles, joinedCircle],
      pendingInvitations: []
    });

    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(initial), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ accepted: true, circleId: 11, message: 'Joined "Cloud Study Cohort".' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(afterAccept), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Encouragement sent to Maya Chen.' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(afterAccept), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ updateId: 9, message: 'Update shared with the circle.' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(afterAccept), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderCircles();

    await waitFor(() => {
      expect(document.getElementById('cd-title')).toHaveTextContent('Morning Deep Work Group');
    });

    // Permitted check-ins for Maya shown without exposing goal title
    expect(screen.getByText('Deep focus writing')).toBeInTheDocument();
    expect(screen.getByText('Invitation to join “Cloud Study Cohort”')).toBeInTheDocument();

    // Accept invitation
    await user.click(screen.getByRole('button', { name: 'Accept invitation' }));
    await waitFor(() => {
      expect(document.getElementById('cd-title')).toHaveTextContent('Cloud Study Cohort');
    });

    // Send encouragement to 1-on-1 Partner
    await user.click(screen.getByRole('button', { name: 'Send encouragement' }));
    await waitFor(() => {
      expect(document.getElementById('partner-feedback')).toHaveTextContent('Encouragement sent to Maya Chen.');
    });

    // Share voluntary update
    await user.type(screen.getByLabelText('Share a progress update with this circle'), 'Completed 20 min review');
    await user.click(screen.getByRole('button', { name: 'Share update' }));
    await waitFor(() => {
      expect(screen.getByText('Update shared with the circle.')).toBeInTheDocument();
    });
  }, 15000);

  it('creates a circle, invites a member, configures explicit privacy preferences, reports, and leaves a circle', async () => {
    const user = userEvent.setup();
    const emptyInitial = makeCirclesPayload({ circles: [], pendingInvitations: [], partner: null });
    const createdCircle = makeCirclesPayload().circles[0];
    const afterCreate = makeCirclesPayload({
      circles: [{ ...createdCircle, name: 'Quiet Readers', members: [createdCircle.members[0]], memberCount: 1 }],
      pendingInvitations: [],
      partner: null
    });

    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(emptyInitial), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ circle: { id: 10, name: 'Quiet Readers', objective: '3x weekly reading', inviteCode: 'GS-4829-DEEP' } }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(afterCreate), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ invitation: { id: 3, email: 'partner@example.com' }, message: 'Invitation sent to partner@example.com.' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(afterCreate), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ privacy: { shareRoutineStatus: true, shareGoalTitle: false, linkedRoutineIds: [100] }, message: 'Sharing preferences updated.' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(afterCreate), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ reportId: 8, message: 'Report submitted for moderation review.' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, message: 'You left "Quiet Readers".' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(emptyInitial), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderCircles();

    // Empty state rendered cleanly
    await waitFor(() => {
      expect(screen.getByText('No circles yet')).toBeInTheDocument();
    });

    // Create circle
    await user.click(screen.getByRole('button', { name: /Create Circle/i }));
    await user.type(screen.getByLabelText('Circle name'), 'Quiet Readers');
    await user.type(screen.getByLabelText('Shared objective'), '3x weekly reading');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(document.getElementById('cd-title')).toHaveTextContent('Quiet Readers');
    });

    // Invite member (CREATOR role)
    await user.click(screen.getByRole('button', { name: /Invite members/i }));
    const inviteDialog = screen.getByRole('dialog');
    await user.type(within(inviteDialog).getByLabelText('Email address'), 'partner@example.com');
    await user.click(within(inviteDialog).getByRole('button', { name: 'Send invite' }));
    await waitFor(() => {
      expect(screen.getByText('Invitation sent to partner@example.com.')).toBeInTheDocument();
    });
    await user.click(within(inviteDialog).getByRole('button', { name: 'Close' }));

    // Privacy controls: opt in explicitly and link routine 100
    await user.click(screen.getByRole('button', { name: /Privacy controls/i }));
    const privDialog = screen.getByRole('dialog');
    await user.click(within(privDialog).getByLabelText(/Share completion status for linked routines/i));
    await user.click(within(privDialog).getByLabelText(/Morning reading session/i));
    await user.click(within(privDialog).getByRole('button', { name: 'Save preferences' }));
    await waitFor(() => {
      expect(screen.getByText('Sharing preferences updated.')).toBeInTheDocument();
    });

    // Report inappropriate behaviour
    await user.click(screen.getByRole('button', { name: 'Report' }));
    const repDialog = screen.getByRole('dialog');
    await user.click(within(repDialog).getByRole('button', { name: 'Submit report' }));
    await waitFor(() => {
      expect(screen.getByText('Report submitted for moderation review.')).toBeInTheDocument();
    });
    await user.click(within(repDialog).getByRole('button', { name: 'Close' }));

    // Leave circle via confirmation dialog
    await user.click(screen.getByRole('button', { name: 'Leave circle' }));
    const leaveDialog = screen.getByRole('dialog');
    await user.click(within(leaveDialog).getByRole('button', { name: 'Confirm leave' }));
    await waitFor(() => {
      expect(screen.getByText('You left "Quiet Readers".')).toBeInTheDocument();
      expect(screen.getByText('No circles yet')).toBeInTheDocument();
    });
  }, 15000);
});
