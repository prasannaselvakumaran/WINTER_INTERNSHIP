import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createInMemoryAppDb(seedUsers = []) {
  const users = seedUsers.map((u) => ({ ...u }));
  const sessions = [];
  const goals = [];
  const routines = [];
  const occurrences = [];
  let failNextQuery = false;

  const dbApi = {
    users,
    sessions,
    goals,
    routines,
    occurrences,
    setFailNextQuery(val) {
      failNextQuery = val;
    },
    async healthCheck() {
      if (failNextQuery) throw new Error('ECONNREFUSED');
    },
    async withTransaction(fn) {
      return fn({ query: dbApi.query });
    },
    async query(sql, params = []) {
      if (failNextQuery) {
        failNextQuery = false;
        throw new Error('Database write failed');
      }

      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT id, full_name, email, password_hash')) {
        const [email] = params;
        return users.filter((u) => u.email === email).slice(0, 1);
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
        const user = users.find((u) => u.id === session.user_id);
        return user ? [user] : [];
      }

      if (normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed')) {
        const [userId] = params;
        return users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('UPDATE users SET onboarding_completed = TRUE')) {
        const [userId] = params;
        const user = users.find((u) => u.id === userId);
        if (user) user.onboarding_completed = 1;
        return { affectedRows: user ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO goals')) {
        const [userId, title, description, category, priority, targetDate] = params;
        const id = goals.length + 1;
        goals.push({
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

      if (normalized.startsWith('SELECT * FROM goals WHERE id = ? AND user_id = ?')) {
        const [goalId, userId] = params;
        return goals.filter((g) => g.id === goalId && g.user_id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT * FROM goals WHERE user_id = ?')) {
        const [userId, status] = params;
        return goals.filter((g) => g.user_id === userId && (!status || g.status === status));
      }

      if (normalized.startsWith('SELECT id, status FROM goals WHERE id = ? AND user_id = ?')) {
        const [goalId, userId] = params;
        return goals
          .filter((g) => g.id === goalId && g.user_id === userId)
          .map((g) => ({ id: g.id, status: g.status }))
          .slice(0, 1);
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
        const id = routines.length + 1;
        routines.push({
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

      if (normalized.startsWith('SELECT * FROM routines WHERE id = ? AND user_id = ?')) {
        const [routineId, userId] = params;
        return routines.filter((r) => r.id === routineId && r.user_id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT * FROM routines WHERE user_id = ?')) {
        const [userId, goalId] = params;
        return routines.filter((r) => r.user_id === userId && (!goalId || r.goal_id === goalId));
      }

      if (normalized.startsWith('SELECT id, status FROM activity_occurrences') || normalized.startsWith('SELECT id FROM activity_occurrences')) {
        const [routineId, userId, scheduledDate] = params;
        return occurrences.filter(
          (o) =>
            o.routine_id === routineId &&
            o.user_id === userId &&
            o.scheduled_date === scheduledDate
        );
      }

      if (normalized.startsWith('DELETE FROM activity_occurrences')) {
        return { affectedRows: 0 };
      }

      if (normalized.startsWith('INSERT INTO activity_history_events')) {
        return { insertId: 1 };
      }

      if (normalized.startsWith('INSERT INTO activity_occurrences')) {
        const [routineId, goalId, userId, scheduledDate, scheduledTime, expectedMinutes, status] = params;
        const id = occurrences.length + 1;
        occurrences.push({
          id,
          routine_id: routineId,
          goal_id: goalId,
          user_id: userId,
          scheduled_date: scheduledDate,
          scheduled_time: scheduledTime,
          expected_minutes: expectedMinutes,
          status: status || 'Pending'
        });
        return { insertId: id };
      }

      throw new Error(`Unhandled query in test mock: ${normalized}`);
    }
  };

  return dbApi;
}

describe('GoalSync Onboarding, Goals & Routines API', () => {
  const testConfig = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-only-secret-key-at-least-32-characters-long',
    BCRYPT_ROUNDS: '4'
  });

  let db;
  let app;

  beforeEach(async () => {
    const hash1 = await bcrypt.hash('Pass1234', 4);
    const hash2 = await bcrypt.hash('Pass1234', 4);

    db = createInMemoryAppDb([
      {
        id: 1,
        full_name: 'Alex Rivera',
        email: 'alex@example.com',
        password_hash: hash1,
        role: 'USER',
        status: 'Active',
        onboarding_completed: 0,
        timezone: 'UTC',
        date_format: 'MMM D, YYYY'
      },
      {
        id: 2,
        full_name: 'Samira Patel',
        email: 'samira@example.com',
        password_hash: hash2,
        role: 'USER',
        status: 'Active',
        onboarding_completed: 1,
        timezone: 'UTC',
        date_format: 'MMM D, YYYY'
      }
    ]);

    app = createApp({ db, config: testConfig });
  });

  async function loginAs(email) {
    const res = await request(app).post('/api/auth/login').send({ email, password: 'Pass1234' });
    return res.headers['set-cookie'];
  }

  it('requires authentication for onboarding, goals, and routines endpoints', async () => {
    const res1 = await request(app).post('/api/onboarding/complete').send({});
    assert.equal(res1.status, 401);

    const res2 = await request(app).get('/api/goals');
    assert.equal(res2.status, 401);

    const res3 = await request(app).get('/api/routines');
    assert.equal(res3.status, 401);
  });

  it('completes onboarding atomically for fixed weekday schedule and prevents duplicate onboarding', async () => {
    const cookie = await loginAs('alex@example.com');

    const res = await request(app)
      .post('/api/onboarding/complete')
      .set('Cookie', cookie)
      .send({
        goal: {
          title: 'Read 12 books this year',
          category: 'Learning',
          description: 'Build a daily reading habit before work',
          priority: 'High',
          targetDate: '2026-12-31'
        },
        routine: {
          name: 'Morning reading session',
          scheduleType: 'fixed',
          scheduledDays: ['Mon', 'Wed', 'Fri'],
          weeklyTarget: 3,
          preferredTime: '7:30 AM',
          expectedMinutes: 20,
          minimumEffort: '5 minutes or 2 pages',
          reminderSetting: '15 min before'
        }
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.onboardingCompleted, true);
    assert.equal(res.body.goal.title, 'Read 12 books this year');
    assert.equal(res.body.goal.userId, 1);
    assert.equal(res.body.routine.name, 'Morning reading session');
    assert.equal(res.body.routine.weeklyTarget, 3);
    assert.deepEqual(res.body.routine.scheduledDays, ['Mon', 'Wed', 'Fri']);

    const goalsRes = await request(app).get('/api/goals').set('Cookie', cookie);
    assert.equal(goalsRes.status, 200);
    assert.equal(goalsRes.body.goals.length, 1);

    const duplicateRes = await request(app)
      .post('/api/onboarding/complete')
      .set('Cookie', cookie)
      .send({
        goal: { title: 'Second goal', category: 'Other', priority: 'Low' },
        routine: {
          name: 'Second routine',
          scheduleType: 'flexible',
          scheduledDays: [],
          weeklyTarget: 2,
          preferredTime: 'Flexible',
          expectedMinutes: 15,
          minimumEffort: '5 min'
        }
      });
    assert.equal(duplicateRes.status, 409);
    assert.equal(duplicateRes.body.error.code, 'ALREADY_ONBOARDED');
  });

  it('rejects contradictory frequency and weekday configurations on the server', async () => {
    const cookie = await loginAs('alex@example.com');

    // Fixed mode with 0 days
    const noDaysRes = await request(app)
      .post('/api/onboarding/complete')
      .set('Cookie', cookie)
      .send({
        goal: { title: 'Run 5K', category: 'Fitness', priority: 'Medium' },
        routine: {
          name: 'Morning jog',
          scheduleType: 'fixed',
          scheduledDays: [],
          preferredTime: '7:30 AM',
          expectedMinutes: 30,
          minimumEffort: '5 min walk'
        }
      });
    assert.equal(noDaysRes.status, 400);

    // Fixed mode with mismatched weeklyTarget
    const mismatchRes = await request(app)
      .post('/api/onboarding/complete')
      .set('Cookie', cookie)
      .send({
        goal: { title: 'Run 5K', category: 'Fitness', priority: 'Medium' },
        routine: {
          name: 'Morning jog',
          scheduleType: 'fixed',
          scheduledDays: ['Mon', 'Wed'],
          weeklyTarget: 5,
          preferredTime: '7:30 AM',
          expectedMinutes: 30,
          minimumEffort: '5 min walk'
        }
      });
    assert.equal(mismatchRes.status, 400);

    // Flexible mode with fixed weekdays supplied
    const flexWithDaysRes = await request(app)
      .post('/api/onboarding/complete')
      .set('Cookie', cookie)
      .send({
        goal: { title: 'Run 5K', category: 'Fitness', priority: 'Medium' },
        routine: {
          name: 'Morning jog',
          scheduleType: 'flexible',
          scheduledDays: ['Mon', 'Fri'],
          weeklyTarget: 3,
          preferredTime: 'Flexible',
          expectedMinutes: 30,
          minimumEffort: '5 min walk'
        }
      });
    assert.equal(flexWithDaysRes.status, 400);
  });

  it('enforces ownership across goals and routines', async () => {
    const alexCookie = await loginAs('alex@example.com');
    const samiraCookie = await loginAs('samira@example.com');

    const goalCreateRes = await request(app)
      .post('/api/goals')
      .set('Cookie', alexCookie)
      .send({
        title: 'Alex Private Goal',
        category: 'Career',
        priority: 'High'
      });
    assert.equal(goalCreateRes.status, 201);
    const alexGoalId = goalCreateRes.body.goal.id;

    // Samira cannot read Alex's goal
    const samiraReadRes = await request(app)
      .get(`/api/goals/${alexGoalId}`)
      .set('Cookie', samiraCookie);
    assert.equal(samiraReadRes.status, 404);

    // Samira cannot attach a routine to Alex's goal
    const samiraRoutineRes = await request(app)
      .post('/api/routines')
      .set('Cookie', samiraCookie)
      .send({
        goalId: alexGoalId,
        name: 'Hijack routine',
        scheduleType: 'flexible',
        scheduledDays: [],
        weeklyTarget: 2,
        preferredTime: '7:30 AM',
        expectedMinutes: 20,
        minimumEffort: '5 min'
      });
    assert.equal(samiraRoutineRes.status, 404);

    // Samira's list does not contain Alex's goal
    const samiraListRes = await request(app).get('/api/goals').set('Cookie', samiraCookie);
    assert.equal(samiraListRes.status, 200);
    assert.equal(samiraListRes.body.goals.length, 0);
  });

  it('returns 500 cleanly if database fails during onboarding save', async () => {
    const cookie = await loginAs('alex@example.com');
    db.setFailNextQuery(true);

    const res = await request(app)
      .post('/api/onboarding/complete')
      .set('Cookie', cookie)
      .send({
        goal: { title: 'Test Goal', category: 'Other', priority: 'Medium' },
        routine: {
          name: 'Test Routine',
          scheduleType: 'flexible',
          scheduledDays: [],
          weeklyTarget: 3,
          preferredTime: 'Flexible',
          expectedMinutes: 20,
          minimumEffort: '5 min'
        }
      });

    assert.equal(res.status, 500);
    assert.equal(res.body.error.code, 'INTERNAL_ERROR');
  });
});
