import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createGoalsRoutinesMockDb({ users = [], goals = [], routines = [], occurrences = [] }) {
  const sessions = [];
  const historyEvents = [];

  const dbApi = {
    users: users.map((u) => ({ ...u })),
    sessions,
    goals: goals.map((g) => ({ ...g })),
    routines: routines.map((r) => ({ ...r })),
    occurrences: occurrences.map((o) => ({ ...o })),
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

      if (normalized.startsWith('SELECT id, full_name, email, last_recovery_ack_date, timezone FROM users')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT * FROM goals WHERE user_id = ? AND status = ?')) {
        const [userId, status] = params;
        return dbApi.goals.filter((g) => g.user_id === userId && g.status === status).reverse();
      }

      if (normalized.startsWith('SELECT * FROM goals WHERE user_id = ?')) {
        const [userId] = params;
        return dbApi.goals.filter((g) => g.user_id === userId).reverse();
      }

      if (normalized.startsWith('SELECT * FROM goals WHERE id = ? AND user_id = ?')) {
        const [goalId, userId] = params;
        return dbApi.goals.filter((g) => g.id === goalId && g.user_id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT id, status FROM goals WHERE id = ? AND user_id = ?')) {
        const [goalId, userId] = params;
        return dbApi.goals
          .filter((g) => g.id === goalId && g.user_id === userId)
          .map((g) => ({ id: g.id, status: g.status }))
          .slice(0, 1);
      }

      if (normalized.startsWith('INSERT INTO goals')) {
        const [userId, title, description, category, priority, targetDate] = params;
        const id = dbApi.goals.length ? Math.max(...dbApi.goals.map((g) => g.id)) + 1 : 1;
        dbApi.goals.push({
          id,
          user_id: userId,
          title,
          description,
          category,
          priority,
          target_date: targetDate,
          status: 'Active',
          outcome_summary: null,
          outcome_current: 0,
          outcome_target: null,
          outcome_unit: null
        });
        return { insertId: id };
      }

      if (normalized.startsWith('UPDATE goals SET title = ?')) {
        const [title, description, category, priority, targetDate, status, goalId, userId] = params;
        const g = dbApi.goals.find((x) => x.id === goalId && x.user_id === userId);
        if (g) {
          g.title = title;
          g.description = description;
          g.category = category;
          g.priority = priority;
          g.target_date = targetDate;
          g.status = status;
        }
        return { affectedRows: g ? 1 : 0 };
      }

      if (normalized.startsWith("UPDATE routines SET status = 'Archived' WHERE goal_id = ?")) {
        const [goalId, userId] = params;
        for (const r of dbApi.routines) {
          if (r.goal_id === goalId && r.user_id === userId && r.status !== 'Archived') {
            r.status = 'Archived';
          }
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('SELECT * FROM routines WHERE user_id = ? AND goal_id = ?')) {
        const [userId, goalId] = params;
        return dbApi.routines.filter((r) => r.user_id === userId && r.goal_id === goalId);
      }

      if (normalized.startsWith('SELECT * FROM routines WHERE user_id = ?')) {
        const [userId] = params;
        return dbApi.routines.filter((r) => r.user_id === userId);
      }

      if (normalized.startsWith('SELECT * FROM routines WHERE id = ? AND user_id = ?')) {
        const [routineId, userId] = params;
        return dbApi.routines.filter((r) => r.id === routineId && r.user_id === userId).slice(0, 1);
      }

      if (normalized.startsWith('INSERT INTO routines')) {
        const [
          goalId,
          userId,
          name,
          scheduleType,
          scheduledDays,
          weeklyTarget,
          preferredTime,
          expectedMinutes,
          minimumEffort,
          reminderSetting
        ] = params;
        const id = dbApi.routines.length ? Math.max(...dbApi.routines.map((r) => r.id)) + 1 : 1;
        dbApi.routines.push({
          id,
          goal_id: goalId,
          user_id: userId,
          name,
          schedule_type: scheduleType,
          scheduled_days: scheduledDays,
          weekly_target: weeklyTarget,
          preferred_time: preferredTime,
          expected_minutes: expectedMinutes,
          minimum_effort: minimumEffort,
          reminder_setting: reminderSetting,
          status: 'Active'
        });
        return { insertId: id };
      }

      if (normalized.startsWith('UPDATE routines SET goal_id = ?')) {
        const [
          goalId,
          name,
          scheduleType,
          scheduledDays,
          weeklyTarget,
          preferredTime,
          expectedMinutes,
          minimumEffort,
          reminderSetting,
          status,
          routineId,
          userId
        ] = params;
        const r = dbApi.routines.find((x) => x.id === routineId && x.user_id === userId);
        if (r) {
          r.goal_id = goalId;
          r.name = name;
          r.schedule_type = scheduleType;
          r.scheduled_days = scheduledDays;
          r.weekly_target = weeklyTarget;
          r.preferred_time = preferredTime;
          r.expected_minutes = expectedMinutes;
          r.minimum_effort = minimumEffort;
          r.reminder_setting = reminderSetting;
          r.status = status;
        }
        return { affectedRows: r ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT ao.id, ao.goal_id, ao.routine_id, ao.scheduled_date, ao.status')) {
        const [userId] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === userId)
          .map((o) => {
            const r = dbApi.routines.find((x) => x.id === o.routine_id);
            return { ...o, routine_name: r?.name || 'Routine' };
          })
          .reverse();
      }

      if (normalized.startsWith('SELECT ahe.id, ahe.goal_id, ahe.routine_id, ahe.event_type')) {
        const [userId] = params;
        return historyEvents
          .filter((e) => e.user_id === userId)
          .map((e) => {
            const r = dbApi.routines.find((x) => x.id === e.routine_id);
            return { ...e, routine_name: r?.name || 'Routine', created_at: '2026-12-08' };
          })
          .reverse();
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

      if (normalized.startsWith('SELECT id, status FROM activity_occurrences')) {
        const [routineId, userId, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.routine_id === routineId && o.user_id === userId && o.scheduled_date === todayIso)
          .map((o) => ({ id: o.id, status: o.status }));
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

      if (normalized.startsWith('SELECT r.*, g.title AS goal_title, g.status AS goal_status FROM routines r')) {
        const [userId] = params;
        return dbApi.routines
          .filter((r) => r.user_id === userId)
          .map((r) => {
            const g = dbApi.goals.find((x) => x.id === r.goal_id);
            return { ...r, goal_title: g?.title || '', goal_status: g?.status || 'Active' };
          });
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
        return dbApi.occurrences.filter(
          (o) => o.user_id === userId && o.scheduled_date >= lookbackIso
        );
      }

      if (normalized.startsWith('INSERT INTO activity_occurrences')) {
        const [routineId, goalId, userId, scheduledDate, scheduledTime, expectedMinutes, status] = params;
        const id = dbApi.occurrences.length ? Math.max(...dbApi.occurrences.map((o) => o.id)) + 1 : 1;
        dbApi.occurrences.push({
          id,
          routine_id: routineId,
          goal_id: goalId,
          user_id: userId,
          scheduled_date: scheduledDate,
          scheduled_time: scheduledTime,
          expected_minutes: expectedMinutes,
          status: status || 'Pending',
          actual_minutes: null,
          actual_detail: null,
          reschedule_count: 0
        });
        return { insertId: id };
      }

      if (normalized.startsWith('UPDATE activity_occurrences SET goal_id = ?')) {
        const [goalId, scheduledTime, expectedMinutes, status, occId, userId] = params;
        const occ = dbApi.occurrences.find((o) => o.id === occId && o.user_id === userId);
        if (occ) {
          occ.goal_id = goalId;
          occ.scheduled_time = scheduledTime;
          occ.expected_minutes = expectedMinutes;
          occ.status = status;
        }
        return { affectedRows: occ ? 1 : 0 };
      }

      if (normalized.startsWith('DELETE FROM activity_occurrences WHERE goal_id = ?')) {
        const [goalId, userId, todayIso] = params;
        for (let i = dbApi.occurrences.length - 1; i >= 0; i -= 1) {
          const o = dbApi.occurrences[i];
          if (
            o.goal_id === goalId &&
            o.user_id === userId &&
            o.scheduled_date >= todayIso &&
            (o.status === 'Pending' || o.status === 'Upcoming')
          ) {
            dbApi.occurrences.splice(i, 1);
          }
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('DELETE FROM activity_occurrences WHERE routine_id = ?')) {
        const [routineId, userId, todayIso] = params;
        for (let i = dbApi.occurrences.length - 1; i >= 0; i -= 1) {
          const o = dbApi.occurrences[i];
          if (
            o.routine_id === routineId &&
            o.user_id === userId &&
            o.scheduled_date >= todayIso &&
            (o.status === 'Pending' || o.status === 'Upcoming')
          ) {
            dbApi.occurrences.splice(i, 1);
          }
        }
        return { affectedRows: 1 };
      }

      throw new Error(`Unhandled query in GoalsRoutines mock: ${normalized}`);
    }
  };

  return dbApi;
}

describe('GoalSync Goals & Routines API', () => {
  const testConfig = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-only-secret-key-at-least-32-characters-long',
    BCRYPT_ROUNDS: '4'
  });

  // Tue Dec 8, 2026 10:00 AM UTC
  const fixedNow = () => new Date('2026-12-08T10:00:00Z');

  let db;
  let app;

  beforeEach(async () => {
    const hash = await bcrypt.hash('Pass1234', 4);
    db = createGoalsRoutinesMockDb({
      users: [
        {
          id: 1,
          full_name: 'Alex Rivera',
          email: 'alex@example.com',
          password_hash: hash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1,
          last_recovery_ack_date: null,
          timezone: 'UTC'
        },
        {
          id: 2,
          full_name: 'Other User',
          email: 'other@example.com',
          password_hash: hash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1,
          last_recovery_ack_date: null,
          timezone: 'UTC'
        }
      ],
      goals: [
        {
          id: 10,
          user_id: 1,
          title: 'Morning reading habit',
          description: 'Read before work',
          category: 'Personal Development',
          priority: 'Medium',
          target_date: null,
          status: 'Active'
        }
      ],
      routines: [
        {
          id: 100,
          goal_id: 10,
          user_id: 1,
          name: 'Morning reading session',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Mon', 'Tue', 'Wed', 'Fri']),
          weekly_target: 4,
          preferred_time: '7:30 AM',
          expected_minutes: 20,
          minimum_effort: '5 min / 2 pages',
          reminder_setting: '15 min before',
          status: 'Active'
        }
      ],
      occurrences: [
        // Historical completed record from Mon Dec 7
        {
          id: 1,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-07',
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Completed',
          actual_minutes: 20,
          actual_detail: 'Completed (20 min)',
          reschedule_count: 0
        },
        // Unlogged commitment for Today (Tue Dec 8)
        {
          id: 2,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-08',
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Pending',
          actual_minutes: null,
          actual_detail: null,
          reschedule_count: 0
        }
      ]
    });

    app = createApp({ db, config: testConfig, nowProvider: fixedNow });
  });

  async function loginAs(email) {
    const res = await request(app).post('/api/auth/login').send({ email, password: 'Pass1234' });
    return res.headers['set-cookie'];
  }

  it('returns enriched workspace with goals, routines, real progress, and preserved history', async () => {
    const cookie = await loginAs('alex@example.com');
    const res = await request(app).get('/api/goals?include=details').set('Cookie', cookie);

    assert.equal(res.status, 200);
    assert.equal(res.body.goals.length, 1);
    const goal = res.body.goals[0];
    assert.equal(goal.title, 'Morning reading habit');
    assert.equal(goal.routines.length, 1);
    assert.equal(goal.adherencePct, 100);
    assert.equal(goal.weeklySessions, 4);
    assert.equal(goal.weeklyMinutes, 80);
    assert.equal(goal.history.length, 1);
    assert.equal(goal.history[0].status, 'Completed');
  });

  it('creates, edits, pauses, resumes, and archives goals while preserving past records and updating Today', async () => {
    const cookie = await loginAs('alex@example.com');

    // Create new goal
    const createRes = await request(app)
      .post('/api/goals')
      .set('Cookie', cookie)
      .send({
        title: 'Run a 5K',
        category: 'Fitness',
        priority: 'High',
        targetDate: '2027-03-01',
        description: 'Build aerobic endurance'
      });
    assert.equal(createRes.status, 201);
    const createdId = createRes.body.goal.id;

    // Edit goal
    const editRes = await request(app)
      .patch(`/api/goals/${createdId}`)
      .set('Cookie', cookie)
      .send({ title: 'Run a 10K' });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.goal.title, 'Run a 10K');

    // Pause original goal 10 -> removes today's Pending occurrence while preserving Dec 7 Completed record!
    const pauseRes = await request(app)
      .patch('/api/goals/10')
      .set('Cookie', cookie)
      .send({ status: 'Paused' });
    assert.equal(pauseRes.status, 200);
    assert.equal(pauseRes.body.goal.status, 'Paused');

    assert.ok(db.occurrences.some((o) => o.id === 1 && o.status === 'Completed'));
    assert.equal(db.occurrences.some((o) => o.id === 2), false);

    // Today dashboard reflects 0 commitments when goal is paused
    const todayPaused = await request(app).get('/api/today').set('Cookie', cookie);
    assert.equal(todayPaused.body.commitments.length, 0);

    // Resume goal 10 -> Today generates active occurrence again without duplicating
    await request(app).patch('/api/goals/10').set('Cookie', cookie).send({ status: 'Active' });
    const todayResumed = await request(app).get('/api/today').set('Cookie', cookie);
    assert.equal(todayResumed.body.commitments.length, 1);

    // Archive goal 10 -> stops routines and future occurrences while keeping Dec 7 history intact
    const archRes = await request(app)
      .patch('/api/goals/10')
      .set('Cookie', cookie)
      .send({ status: 'Archived' });
    assert.equal(archRes.status, 200);
    assert.equal(db.routines.find((r) => r.id === 100).status, 'Archived');
    assert.ok(db.occurrences.some((o) => o.id === 1 && o.status === 'Completed'));
  });

  it('creates flexible and weekday routines, edits schedules without altering past records, and enforces ownership', async () => {
    const cookie = await loginAs('alex@example.com');
    const otherCookie = await loginAs('other@example.com');

    // Create flexible routine
    const flexRes = await request(app)
      .post('/api/routines')
      .set('Cookie', cookie)
      .send({
        goalId: 10,
        name: 'Evening summary',
        scheduleType: 'flexible',
        scheduledDays: [],
        weeklyTarget: 3,
        preferredTime: '8:30 PM',
        expectedMinutes: 15,
        minimumEffort: '2 bullets',
        reminderSetting: 'None'
      });
    assert.equal(flexRes.status, 201);
    assert.equal(flexRes.body.routine.weeklyTarget, 3);
    assert.deepEqual(flexRes.body.routine.scheduledDays, []);

    // Edit routine 100 schedule (changes time, duration, and removes Tue from fixed days)
    const editRoutine = await request(app)
      .patch('/api/routines/100')
      .set('Cookie', cookie)
      .send({
        name: 'Updated reading',
        scheduleType: 'fixed',
        scheduledDays: ['Mon', 'Wed', 'Fri'],
        weeklyTarget: 3,
        preferredTime: '6:30 PM',
        expectedMinutes: 30,
        minimumEffort: '10 min'
      });
    assert.equal(editRoutine.status, 200);
    assert.equal(editRoutine.body.routine.weeklyTarget, 3);

    // Past Dec 7 completed occurrence MUST NOT be modified!
    const pastOcc = db.occurrences.find((o) => o.id === 1);
    assert.equal(pastOcc.scheduled_time, '7:30 AM');
    assert.equal(pastOcc.expected_minutes, 20);
    assert.equal(pastOcc.status, 'Completed');

    // Today (Tue) unlogged occurrence was stopped because Tue is no longer scheduled
    assert.equal(db.occurrences.some((o) => o.id === 2), false);

    // Pause and resume flexible routine
    const pauseR = await request(app)
      .patch(`/api/routines/${flexRes.body.routine.id}`)
      .set('Cookie', cookie)
      .send({ status: 'Paused' });
    assert.equal(pauseR.status, 200);
    assert.equal(pauseR.body.routine.status, 'Paused');

    // Rejects contradictory schedule update
    const badUpdate = await request(app)
      .patch('/api/routines/100')
      .set('Cookie', cookie)
      .send({
        scheduleType: 'flexible',
        scheduledDays: ['Mon'],
        weeklyTarget: 2
      });
    assert.equal(badUpdate.status, 400);

    // Enforces ownership: other user cannot update Alex's routine or goal
    const hijackRoutine = await request(app)
      .patch('/api/routines/100')
      .set('Cookie', otherCookie)
      .send({ name: 'Hacked' });
    assert.equal(hijackRoutine.status, 404);

    const hijackGoal = await request(app)
      .patch('/api/goals/10')
      .set('Cookie', otherCookie)
      .send({ status: 'Archived' });
    assert.equal(hijackGoal.status, 404);
  });
});
