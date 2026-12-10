import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createProgressMockDb({
  users = [],
  goals = [],
  routines = [],
  occurrences = [],
  reflections = []
}) {
  const sessions = [];
  const historyEvents = [];

  const dbApi = {
    users: users.map((u) => ({ ...u })),
    sessions,
    goals: goals.map((g) => ({ ...g })),
    routines: routines.map((r) => ({ ...r })),
    occurrences: occurrences.map((o) => ({ ...o })),
    reflections: reflections.map((r) => ({ ...r })),
    historyEvents,
    async healthCheck() {},
    async withTransaction(fn) {
      return fn({ query: dbApi.query });
    },
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT id, full_name, email, password_hash')) {
        const [email] = params;
        return dbApi.users.filter((u) => u.email === email).slice(0, 1);
      }

      if (normalized.startsWith('INSERT INTO user_sessions')) {
        const [userId, tokenJti, userAgent, ipAddress, expiresAt] = params;
        sessions.push({
          id: sessions.length + 1,
          user_id: userId,
          token_jti: tokenJti,
          user_agent: userAgent,
          ip_address: ipAddress,
          revoked_at: null,
          expires_at: expiresAt
        });
        return { insertId: sessions.length };
      }

      if (normalized.startsWith('SELECT u.id, u.full_name, u.email, u.role')) {
        const [jti, userId] = params;
        const session = sessions.find(
          (s) => s.token_jti === jti && s.user_id === userId && s.revoked_at === null
        );
        if (!session) return [];
        const user = dbApi.users.find((u) => u.id === session.user_id);
        return user ? [user] : [];
      }

      if (normalized.startsWith('SELECT id FROM users WHERE id = ?')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).map((u) => ({ id: u.id })).slice(0, 1);
      }

      if (normalized.startsWith('SELECT id, full_name, email, last_recovery_ack_date, timezone FROM users')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT id, routine_id, goal_id, status, scheduled_date FROM activity_occurrences')) {
        const [userId, todayIso] = params;
        return dbApi.occurrences.filter(
          (o) =>
            o.user_id === userId &&
            o.scheduled_date < todayIso &&
            (o.status === 'Pending' || o.status === 'Upcoming')
        );
      }

      if (normalized.startsWith("UPDATE activity_occurrences SET status = 'Missed'")) {
        const [id, userId] = params;
        const occ = dbApi.occurrences.find((o) => o.id === id && o.user_id === userId);
        if (occ) occ.status = 'Missed';
        return { affectedRows: occ ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO activity_history_events')) {
        const [occId, routineId, goalId, userId, eventType, prevStatus, newStatus, detail] = params;
        historyEvents.push({
          id: historyEvents.length + 1,
          occurrence_id: occId,
          routine_id: routineId,
          goal_id: goalId,
          user_id: userId,
          event_type: eventType,
          previous_status: prevStatus,
          new_status: newStatus,
          detail
        });
        return { insertId: historyEvents.length };
      }

      if (normalized.startsWith('SELECT * FROM goals WHERE user_id = ?')) {
        const [userId] = params;
        return dbApi.goals.filter((g) => g.user_id === userId).reverse();
      }

      if (normalized.startsWith('SELECT * FROM routines WHERE user_id = ?')) {
        const [userId] = params;
        return dbApi.routines.filter((r) => r.user_id === userId);
      }

      if (normalized.startsWith('SELECT r.*, g.title AS goal_title, g.status AS goal_status FROM routines r')) {
        const [userId] = params;
        return dbApi.routines
          .filter((r) => r.user_id === userId)
          .map((r) => {
            const g = dbApi.goals.find((x) => x.id === r.goal_id);
            return { ...r, goal_title: g?.title || '', goal_status: g?.status || 'Active' };
          });
      }

      if (normalized.startsWith('SELECT ao.id, ao.routine_id, ao.goal_id, ao.scheduled_date, ao.scheduled_time')) {
        const [userId, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === userId && o.scheduled_date <= todayIso)
          .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date) || a.id - b.id);
      }

      if (normalized.startsWith('SELECT ao.id, ao.goal_id, ao.routine_id, ao.scheduled_date, ao.status')) {
        const [userId] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === userId)
          .map((o) => {
            const r = dbApi.routines.find((x) => x.id === o.routine_id);
            return { ...o, routine_name: r?.name || '' };
          })
          .sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date) || b.id - a.id);
      }

      if (normalized.startsWith('SELECT ahe.id, ahe.goal_id, ahe.routine_id')) {
        const [userId] = params;
        return dbApi.historyEvents.filter((e) => e.user_id === userId);
      }

      if (normalized.startsWith('SELECT routine_id FROM activity_occurrences WHERE user_id = ? AND scheduled_date = ?')) {
        const [userId, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === userId && o.scheduled_date === todayIso)
          .map((o) => ({ routine_id: o.routine_id }));
      }

      if (normalized.startsWith('SELECT routine_id, status FROM activity_occurrences WHERE user_id = ? AND scheduled_date BETWEEN ? AND ?')) {
        const [userId, startIso, endIso] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === userId && o.scheduled_date >= startIso && o.scheduled_date <= endIso)
          .map((o) => ({ routine_id: o.routine_id, status: o.status }));
      }

      if (normalized.startsWith('INSERT INTO activity_occurrences')) {
        const [routineId, goalId, userId, scheduledDate, scheduledTime, expectedMinutes, status] = params;
        const id = dbApi.occurrences.length + 1;
        dbApi.occurrences.push({
          id,
          routine_id: routineId,
          goal_id: goalId,
          user_id: userId,
          scheduled_date: scheduledDate,
          scheduled_time: scheduledTime,
          expected_minutes: expectedMinutes,
          status,
          actual_minutes: null,
          actual_detail: null,
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        });
        return { insertId: id };
      }

      if (normalized.startsWith('SELECT ao.*, r.name AS routine_name, r.minimum_effort, r.allow_minimum, g.title AS goal_title FROM activity_occurrences ao')) {
        const [userId, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === userId && o.scheduled_date === todayIso)
          .map((o) => {
            const r = dbApi.routines.find((x) => x.id === o.routine_id);
            const g = dbApi.goals.find((x) => x.id === o.goal_id);
            return { ...o, routine_name: r.name, minimum_effort: r.minimum_effort, allow_minimum: r.allow_minimum ?? 1, goal_title: g.title };
          });
      }

      if (normalized.startsWith('SELECT id, routine_id, goal_id, scheduled_date, status, reschedule_count FROM activity_occurrences')) {
        const [userId, lookbackIso] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === userId && o.scheduled_date >= lookbackIso)
          .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date) || a.id - b.id);
      }

      if (normalized.startsWith('SELECT id FROM weekly_reflections')) {
        const [userId, weekStartIso] = params;
        return dbApi.reflections
          .filter((r) => r.user_id === userId && r.week_start_date === weekStartIso)
          .map((r) => ({ id: r.id }));
      }

      if (normalized.startsWith('SELECT * FROM weekly_reflections')) {
        const [userId, weekStartIso] = params;
        return dbApi.reflections
          .filter((r) => r.user_id === userId && r.week_start_date === weekStartIso)
          .slice(0, 1);
      }

      if (normalized.startsWith('INSERT INTO weekly_reflections')) {
        const [userId, weekStartDate, wentWell, barriers, scheduleRealistic, nextWeekChange] = params;
        const id = dbApi.reflections.length + 1;
        dbApi.reflections.push({
          id,
          user_id: userId,
          week_start_date: weekStartDate,
          went_well: wentWell,
          barriers,
          schedule_realistic: scheduleRealistic,
          next_week_change: nextWeekChange,
          updated_at: '2026-12-08T13:00:00.000Z'
        });
        return { insertId: id };
      }

      if (normalized.startsWith('UPDATE weekly_reflections')) {
        const [wentWell, barriers, scheduleRealistic, nextWeekChange, id, userId] = params;
        const row = dbApi.reflections.find((r) => r.id === id && r.user_id === userId);
        if (row) {
          row.went_well = wentWell;
          row.barriers = barriers;
          row.schedule_realistic = scheduleRealistic;
          row.next_week_change = nextWeekChange;
          row.updated_at = '2026-12-08T13:05:00.000Z';
        }
        return { affectedRows: row ? 1 : 0 };
      }

      throw new Error(`Unhandled SQL in progress mock DB: ${normalized}`);
    }
  };

  return dbApi;
}

describe('GoalSync Progress Analytics API', () => {
  const fixedNow = () => new Date('2026-12-08T13:00:00.000Z'); // Tuesday Dec 8, 2026
  const passwordHash = bcrypt.hashSync('Str0ng!Pass2026', 4);

  const users = [
    {
      id: 1,
      full_name: 'Alex Rivera',
      email: 'alex@example.com',
      password_hash: passwordHash,
      role: 'USER',
      status: 'Active',
      onboarding_completed: 1,
      last_recovery_ack_date: '2026-12-08',
      timezone: 'UTC'
    },
    {
      id: 2,
      full_name: 'Maya Chen',
      email: 'maya@example.com',
      password_hash: passwordHash,
      role: 'USER',
      status: 'Active',
      onboarding_completed: 1,
      last_recovery_ack_date: null,
      timezone: 'UTC'
    }
  ];

  let config;
  let db;
  let app;

  beforeEach(() => {
    config = loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: 'test-only-secret-key-at-least-32-characters-long',
      BCRYPT_ROUNDS: '4'
    });
    db = createProgressMockDb({
      users,
      goals: [
        {
          id: 10,
          user_id: 1,
          title: 'Build morning reading habit',
          description: 'Read consistently',
          category: 'Personal Development',
          priority: 'High',
          target_date: '2027-02-01',
          status: 'Active',
          outcome_summary: '2 books finished',
          outcome_current: 2,
          outcome_target: 5,
          outcome_unit: 'books'
        },
        {
          id: 11,
          user_id: 1,
          title: 'Daily deep writing',
          description: 'Draft articles',
          category: 'Career',
          priority: 'Medium',
          target_date: null,
          status: 'Active',
          outcome_summary: null,
          outcome_current: 0,
          outcome_target: null,
          outcome_unit: null
        },
        {
          id: 20,
          user_id: 2,
          title: 'Maya private goal',
          description: null,
          category: 'Fitness',
          priority: 'Medium',
          target_date: null,
          status: 'Active',
          outcome_summary: null,
          outcome_current: 0,
          outcome_target: null,
          outcome_unit: null
        }
      ],
      routines: [
        {
          id: 100,
          goal_id: 10,
          user_id: 1,
          name: 'Morning reading session',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Mon', 'Wed', 'Fri']),
          weekly_target: 3,
          preferred_time: '7:30 AM',
          expected_minutes: 20,
          minimum_effort: '5 min / 2 pages',
          allow_minimum: 1,
          reminder_setting: '15 min before',
          status: 'Active'
        },
        {
          id: 101,
          goal_id: 11,
          user_id: 1,
          name: 'Strict deep writing block',
          schedule_type: 'flexible',
          scheduled_days: JSON.stringify([]),
          weekly_target: 4,
          preferred_time: '10:00 AM',
          expected_minutes: 45,
          minimum_effort: 'None',
          allow_minimum: 0,
          reminder_setting: 'None',
          status: 'Active'
        },
        {
          id: 200,
          goal_id: 20,
          user_id: 2,
          name: 'Maya sprint',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Tue']),
          weekly_target: 1,
          preferred_time: '6:00 AM',
          expected_minutes: 30,
          minimum_effort: '10 min walk',
          allow_minimum: 1,
          reminder_setting: 'None',
          status: 'Active'
        }
      ],
      occurrences: [
        // Earlier streak run in November (3 scheduled days -> personal best = 3, rest days ignored)
        {
          id: 1,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-11-16', // Mon
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Completed',
          actual_minutes: 20,
          actual_detail: 'Completed (20 min)',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 2,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-11-18', // Wed (Tue rest day between)
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Completed',
          actual_minutes: 20,
          actual_detail: 'Completed (20 min)',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 3,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-11-20', // Fri
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Minimum completed',
          actual_minutes: null,
          actual_detail: 'Logged 5 min / 2 pages',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 4,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-11-22', // Sun -> Missed breaks November streak
          scheduled_time: '10:00 AM',
          expected_minutes: 45,
          status: 'Missed',
          actual_minutes: null,
          actual_detail: null,
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        // Last 7 days window: 2026-12-02 through 2026-12-08
        {
          id: 10,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-02', // Wed
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Completed',
          actual_minutes: 20,
          actual_detail: 'Completed (20 min)',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 11,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-12-02', // Wed (postponed)
          scheduled_time: '10:00 AM',
          expected_minutes: 45,
          status: 'Rescheduled',
          actual_minutes: null,
          actual_detail: 'Moved to Thu, Dec 3 · 4:00 PM',
          skip_reason: null,
          rescheduled_to_date: '2026-12-03',
          rescheduled_to_time: '4:00 PM',
          reschedule_count: 1
        },
        {
          id: 12,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-12-03', // Thu: routine 101 disallows minimum (allow_minimum = 0)
          scheduled_time: '4:00 PM',
          expected_minutes: 45,
          status: 'Minimum completed',
          actual_minutes: null,
          actual_detail: 'Logged quick notes',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 13,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-04', // Fri: routine 100 allows minimum -> qualifies!
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Minimum completed',
          actual_minutes: null,
          actual_detail: 'Logged 5 min / 2 pages',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 14,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-12-04', // Fri unresolved past item -> auto-rolls over to Missed
          scheduled_time: '10:00 AM',
          expected_minutes: 45,
          status: 'Pending',
          actual_minutes: null,
          actual_detail: null,
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        // Dec 5 Sat -> Rest day for Alex (no occurrences)
        {
          id: 15,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-12-06', // Sun -> Skipped (distinct from Missed)
          scheduled_time: '10:00 AM',
          expected_minutes: 45,
          status: 'Skipped',
          actual_minutes: null,
          actual_detail: 'Travel day',
          skip_reason: 'Travel day',
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 16,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-07', // Mon -> Completed (day 1 of new current streak after Dec 4 Missed)
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Completed',
          actual_minutes: 20,
          actual_detail: 'Completed (20 min)',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 17,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-12-07', // Mon -> Second reschedule for routine 101 -> triggers insight
          scheduled_time: '10:00 AM',
          expected_minutes: 45,
          status: 'Rescheduled',
          actual_minutes: null,
          actual_detail: 'Moved to Tue, Dec 8 · 10:00 AM',
          skip_reason: null,
          rescheduled_to_date: '2026-12-08',
          rescheduled_to_time: '10:00 AM',
          reschedule_count: 2
        },
        {
          id: 18,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-08', // Tue (Today) -> Completed (day 2 of current streak)
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Completed',
          actual_minutes: 20,
          actual_detail: 'Completed (20 min)',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        },
        {
          id: 19,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-12-08', // Tue (Today) -> Partial effort does not count as completed
          scheduled_time: '10:00 AM',
          expected_minutes: 45,
          status: 'Partially completed',
          actual_minutes: 15,
          actual_detail: 'Logged: Outline only (15 min)',
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0
        }
      ]
    });
    app = createApp({ db, config, nowProvider: fixedNow });
  });

  async function loginAgent(email) {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/login')
      .send({ email, password: 'Str0ng!Pass2026' });
    assert.equal(res.status, 200);
    return agent;
  }

  it('requires authentication and strictly enforces user ownership on filters and reflections', async () => {
    const unauth = await request(app).get('/api/progress');
    assert.equal(unauth.status, 401);

    const unauthRef = await request(app)
      .post('/api/progress/reflection')
      .send({ wentWell: 'Test' });
    assert.equal(unauthRef.status, 401);

    const alexAgent = await loginAgent('alex@example.com');
    const crossGoal = await alexAgent.get('/api/progress?goalId=20');
    assert.equal(crossGoal.status, 404);
    assert.equal(crossGoal.body.error.code, 'GOAL_NOT_FOUND');

    const crossRoutine = await alexAgent.get('/api/progress?routineId=200');
    assert.equal(crossRoutine.status, 404);
    assert.equal(crossRoutine.body.error.code, 'ROUTINE_NOT_FOUND');

    const mismatch = await alexAgent.get('/api/progress?goalId=10&routineId=101');
    assert.equal(mismatch.status, 400);
    assert.equal(mismatch.body.error.code, 'VALIDATION_ERROR');
  });

  it('calculates separated activity counts, adherence, streaks, rest days, minimum eligibility, and goal outcomes accurately', async () => {
    const alexAgent = await loginAgent('alex@example.com');

    const res = await alexAgent.get('/api/progress?range=7');
    assert.equal(res.status, 200);
    assert.equal(res.body.startDate, '2026-12-02');
    assert.equal(res.body.endDate, '2026-12-08');

    // Summary assertions:
    // Dec 2-8 occurrences (id 10..19, 10 items):
    // Completed: 3 (id 10, 16, 18)
    // Minimum completed: 2 raw (id 12 + id 13), ONLY 1 qualifies (id 13, routine 100); id 12 disallowed (routine 101)
    // Partially completed: 1 (id 19)
    // Skipped: 1 (id 15) -- kept separate from Missed!
    // Missed: 1 (id 14 auto rolled over from Pending on Dec 4!)
    // Rescheduled: 2 (id 11, 17) -- NOT completed, excluded from eligible denominator!
    const s = res.body.summary;
    assert.equal(s.completed, 3);
    assert.equal(s.minimumCompleted, 2);
    assert.equal(s.qualifyingMinimumCompleted, 1);
    assert.equal(s.nonQualifyingMinimumCompleted, 1);
    assert.equal(s.partiallyCompleted, 1);
    assert.equal(s.skipped, 1);
    assert.equal(s.missed, 1);
    assert.equal(s.rescheduled, 2);
    assert.equal(s.eligible, 8); // 3 + 2 + 1 + 1 + 1 = 8 (excludes 2 Rescheduled)
    assert.equal(s.qualifyingTotal, 4); // 3 full + 1 qualifying minimum
    assert.equal(s.adherencePct, 50); // 4 / 8 = 50%

    // Schedule-aware streaks:
    // November run: Nov 16 (Completed), Nov 18 (Completed), Nov 20 (Qualifying min) -> 3 days! (Broken Nov 22 Missed)
    // Dec run: Dec 4 had Missed -> Dec 6 Skipped -> Dec 7 Completed (1), Dec 8 Completed (2) -> current = 2, best = 3
    assert.equal(res.body.streaks.current, 2);
    assert.equal(res.body.streaks.best, 3);
    assert.deepEqual(res.body.streaks.bestWindow, {
      startDate: '2026-11-16',
      endDate: '2026-11-20'
    });

    // Rest day verification (Dec 5 Sat)
    const dec5 = res.body.dailyHistory.find((d) => d.date === '2026-12-05');
    assert.equal(dec5.isRestDay, true);
    assert.equal(dec5.dayState, 'rest');
    assert.equal(dec5.records.length, 0);

    // Non-qualifying minimum completion flag visible on Dec 3 record
    const dec3 = res.body.dailyHistory.find((d) => d.date === '2026-12-03');
    assert.equal(dec3.records[0].status, 'Minimum completed');
    assert.equal(dec3.records[0].minimumAllowed, false);
    assert.equal(dec3.records[0].minimumQualifies, false);

    // Goal outcome progress stays separate from routine adherence
    const goal10 = res.body.goalProgress.find((g) => g.goalId === 10);
    assert.equal(goal10.routineAdherencePct, 100); // 4 qualifying / 4 eligible
    assert.equal(goal10.outcome.hasTarget, true);
    assert.equal(goal10.outcome.pct, 40); // 2 of 5 books (NOT 100%!)

    const goal11 = res.body.goalProgress.find((g) => g.goalId === 11);
    assert.equal(goal11.routineAdherencePct, 0); // 0 qualifying / 4 eligible
    assert.equal(goal11.outcome.hasTarget, false);

    // Real insights computed (not fabricated)
    assert.ok(
      res.body.insights.some(
        (ins) =>
          ins.id === 'frequently-postponed' &&
          ins.description.includes('Strict deep writing block') &&
          ins.description.includes('2 times')
      )
    );
    assert.ok(
      res.body.insights.some(
        (ins) =>
          ins.id === 'most-consistent' &&
          ins.description.includes('Morning reading session') &&
          ins.description.includes('4 of 4')
      )
    );
  });

  it('agrees with Today and Goals & Routines endpoints for streaks and adherence', async () => {
    const alexAgent = await loginAgent('alex@example.com');

    const progressRes = await alexAgent.get('/api/progress?range=30');
    const todayRes = await alexAgent.get('/api/today');
    const goalsRes = await alexAgent.get('/api/goals?include=details');

    assert.equal(progressRes.status, 200);
    assert.equal(todayRes.status, 200);
    assert.equal(goalsRes.status, 200);

    // Streaks match Today exactly
    assert.equal(progressRes.body.streaks.current, todayRes.body.streaks.current);
    assert.equal(progressRes.body.streaks.best, todayRes.body.streaks.best);

    // Adherence matches Goals & Routines workspace for all-time (30-day window covers all occurrences)
    const pGoal10 = progressRes.body.goalProgress.find((g) => g.goalId === 10);
    const wGoal10 = goalsRes.body.goals.find((g) => g.id === 10);
    assert.equal(pGoal10.routineAdherencePct, wGoal10.adherencePct);
    assert.equal(pGoal10.qualifyingCompletions, wGoal10.completedCount);
    assert.equal(pGoal10.eligibleCount, wGoal10.eligibleCount);

    const pGoal11 = progressRes.body.goalProgress.find((g) => g.goalId === 11);
    const wGoal11 = goalsRes.body.goals.find((g) => g.id === 11);
    assert.equal(pGoal11.routineAdherencePct, wGoal11.adherencePct);
    assert.equal(pGoal11.qualifyingCompletions, wGoal11.completedCount);
    assert.equal(pGoal11.eligibleCount, wGoal11.eligibleCount);
  });

  it('supports date range, goal, and routine filters plus weekly reflection validation and persistence', async () => {
    const alexAgent = await loginAgent('alex@example.com');

    // Goal filter = 10 over 30 days
    const filtered = await alexAgent.get('/api/progress?range=30&goalId=10&routineId=100');
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.dailyHistory.length, 30);
    assert.equal(filtered.body.summary.completed, 5); // 2 in Nov + 3 in Dec
    assert.equal(filtered.body.summary.minimumCompleted, 2); // 1 in Nov + 1 in Dec
    assert.equal(filtered.body.summary.missed, 0);
    assert.equal(filtered.body.summary.adherencePct, 100); // 7 / 7 eligible Routine 100 commitments
    assert.equal(filtered.body.goalProgress.length, 1);

    // Reject completely blank reflection
    const blankRes = await alexAgent
      .post('/api/progress/reflection')
      .send({ wentWell: '   ', barriers: '', scheduleRealistic: '', nextWeekChange: '' });
    assert.equal(blankRes.status, 400);

    // Save reflection & verify persistence + upsert update
    const saveRes = await alexAgent.post('/api/progress/reflection').send({
      wentWell: 'Morning reading before checking messages worked reliably.',
      barriers: '10 AM writing felt rushed.',
      scheduleRealistic: 'Mostly yes except 10 AM slot',
      nextWeekChange: 'Move writing to 4:00 PM'
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.body.message, 'Reflection saved for this week.');
    assert.equal(saveRes.body.reflection.weekStartDate, '2026-12-07');

    // Update same week's reflection cleanly
    const updateRes = await alexAgent.post('/api/progress/reflection').send({
      wentWell: 'Updated reflection note',
      barriers: '',
      scheduleRealistic: 'Yes',
      nextWeekChange: ''
    });
    assert.equal(updateRes.status, 200);
    assert.equal(db.reflections.length, 1);

    const afterGet = await alexAgent.get('/api/progress?range=7');
    assert.equal(afterGet.body.reflection.wentWell, 'Updated reflection note');
    assert.equal(afterGet.body.reflection.scheduleRealistic, 'Yes');
  });
});
