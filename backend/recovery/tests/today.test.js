import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createTodayMockDb({ users = [], goals = [], routines = [], occurrences = [] }) {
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

      if (normalized.startsWith('UPDATE users SET last_recovery_ack_date = ?')) {
        const [ackDate, userId] = params;
        const u = dbApi.users.find((x) => x.id === userId);
        if (u) u.last_recovery_ack_date = ackDate;
        return { affectedRows: u ? 1 : 0 };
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
        const [occId, routineId, goalId, userId, eventType, prevStatus, newStatus, detail] =
          params.length === 8
            ? params
            : [null, params[0], params[1], params[2], normalized.includes('recovery_paused') ? 'recovery_paused' : normalized.includes('recovery_adjusted') ? 'recovery_adjusted' : 'recovery_resumed', params[3], null, params[4] || null];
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

      if (normalized.startsWith('SELECT r.*, g.title AS goal_title, g.status AS goal_status FROM routines r')) {
        const [userId] = params;
        return dbApi.routines
          .filter((r) => r.user_id === userId)
          .map((r) => {
            const g = dbApi.goals.find((x) => x.id === r.goal_id);
            return { ...r, goal_title: g?.title || '', goal_status: g?.status || 'Active' };
          });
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
        if (normalized.includes('parent_occurrence_id')) {
          const [
            routineId,
            goalId,
            userId,
            scheduledDate,
            scheduledTime,
            expectedMinutes,
            status,
            actualDetail,
            rescheduleCount,
            parentOccId
          ] = params;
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
            actual_detail: actualDetail,
            skip_reason: null,
            rescheduled_to_date: null,
            rescheduled_to_time: null,
            reschedule_count: rescheduleCount,
            parent_occurrence_id: parentOccId
          });
          return { insertId: id };
        }
        const [routineId, goalId, userId, scheduledDate, scheduledTime, expectedMinutes, status] =
          params;
        const id = dbApi.occurrences.length + 1;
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
          skip_reason: null,
          rescheduled_to_date: null,
          rescheduled_to_time: null,
          reschedule_count: 0,
          parent_occurrence_id: null
        });
        return { insertId: id };
      }

      if (normalized.startsWith('SELECT ao.*, r.name AS routine_name, r.minimum_effort, r.allow_minimum, g.title AS goal_title FROM activity_occurrences ao')) {
        if (normalized.includes('WHERE ao.id = ? AND ao.user_id = ?')) {
          const [occId, userId] = params;
          return dbApi.occurrences
            .filter((o) => o.id === occId && o.user_id === userId)
            .map((o) => {
              const r = dbApi.routines.find((x) => x.id === o.routine_id);
              const g = dbApi.goals.find((x) => x.id === o.goal_id);
              return { ...o, routine_name: r.name, minimum_effort: r.minimum_effort, allow_minimum: r.allow_minimum ?? 1, goal_title: g.title };
            });
        }
        if (normalized.includes('WHERE ao.id = ? LIMIT 1')) {
          const [occId] = params;
          return dbApi.occurrences
            .filter((o) => o.id === occId)
            .map((o) => {
              const r = dbApi.routines.find((x) => x.id === o.routine_id);
              const g = dbApi.goals.find((x) => x.id === o.goal_id);
              return { ...o, routine_name: r.name, minimum_effort: r.minimum_effort, allow_minimum: r.allow_minimum ?? 1, goal_title: g.title };
            });
        }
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

      if (normalized.startsWith('UPDATE activity_occurrences SET status = \'Rescheduled\'')) {
        const [resDate, resTime, nextCount, detail, occId, userId] = params;
        const occ = dbApi.occurrences.find((o) => o.id === occId && o.user_id === userId);
        if (occ) {
          occ.status = 'Rescheduled';
          occ.rescheduled_to_date = resDate;
          occ.rescheduled_to_time = resTime;
          occ.reschedule_count = nextCount;
          occ.actual_detail = detail;
        }
        return { affectedRows: occ ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE activity_occurrences SET status = ?')) {
        const [status, actualMinutes, actualDetail, skipReason, occId, userId] = params;
        const occ = dbApi.occurrences.find((o) => o.id === occId && o.user_id === userId);
        if (occ) {
          occ.status = status;
          occ.actual_minutes = actualMinutes;
          occ.actual_detail = actualDetail;
          occ.skip_reason = skipReason;
        }
        return { affectedRows: occ ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT id, goal_id, name, status, expected_minutes, preferred_time FROM routines')) {
        const [routineId, userId] = params;
        return dbApi.routines.filter((r) => r.id === routineId && r.user_id === userId).slice(0, 1);
      }

      if (normalized.startsWith("UPDATE routines SET status = 'Paused'")) {
        const [routineId, userId] = params;
        const r = dbApi.routines.find((x) => x.id === routineId && x.user_id === userId);
        if (r) r.status = 'Paused';
        return { affectedRows: r ? 1 : 0 };
      }

      if (normalized.startsWith("UPDATE routines SET status = 'Active', expected_minutes = ?, preferred_time = ?")) {
        const [mins, time, routineId, userId] = params;
        const r = dbApi.routines.find((x) => x.id === routineId && x.user_id === userId);
        if (r) {
          r.status = 'Active';
          r.expected_minutes = mins;
          r.preferred_time = time;
        }
        return { affectedRows: r ? 1 : 0 };
      }

      if (normalized.startsWith("UPDATE routines SET status = 'Active' WHERE")) {
        const [routineId, userId] = params;
        const r = dbApi.routines.find((x) => x.id === routineId && x.user_id === userId);
        if (r) r.status = 'Active';
        return { affectedRows: r ? 1 : 0 };
      }

      if (normalized.startsWith('DELETE FROM activity_occurrences')) {
        const [routineId, userId, todayIso] = params;
        for (let i = dbApi.occurrences.length - 1; i >= 0; i -= 1) {
          const o = dbApi.occurrences[i];
          if (
            o.routine_id === routineId &&
            o.user_id === userId &&
            o.scheduled_date === todayIso &&
            (o.status === 'Pending' || o.status === 'Upcoming')
          ) {
            dbApi.occurrences.splice(i, 1);
          }
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('SELECT id, status FROM activity_occurrences')) {
        const [routineId, userId, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.routine_id === routineId && o.user_id === userId && o.scheduled_date === todayIso)
          .map((o) => ({ id: o.id, status: o.status }));
      }

      if (normalized.startsWith('SELECT id FROM activity_occurrences')) {
        const [routineId, userId, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.routine_id === routineId && o.user_id === userId && o.scheduled_date === todayIso)
          .map((o) => ({ id: o.id }));
      }

      if (normalized.startsWith('UPDATE activity_occurrences SET expected_minutes = ?')) {
        const [mins, time, status, occId, userId] = params;
        const occ = dbApi.occurrences.find((o) => o.id === occId && o.user_id === userId);
        if (occ) {
          occ.expected_minutes = mins;
          occ.scheduled_time = time;
          occ.status = status;
        }
        return { affectedRows: occ ? 1 : 0 };
      }

      throw new Error(`Unhandled query in Today test mock: ${normalized}`);
    }
  };

  return dbApi;
}

describe('GoalSync Today Dashboard API', () => {
  const testConfig = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-only-secret-key-at-least-32-characters-long',
    BCRYPT_ROUNDS: '4'
  });

  // Fixed reference clock: Tuesday, Dec 8, 2026 at 1:00 PM UTC
  const fixedNow = () => new Date('2026-12-08T13:00:00Z');

  let db;
  let app;

  beforeEach(async () => {
    const hash = await bcrypt.hash('Pass1234', 4);
    db = createTodayMockDb({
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
          timezone: 'UTC',
          date_format: 'MMM D, YYYY'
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
          timezone: 'UTC',
          date_format: 'MMM D, YYYY'
        }
      ],
      goals: [
        { id: 10, user_id: 1, title: 'Morning reading habit', status: 'Active' },
        { id: 11, user_id: 1, title: 'Cloud certification', status: 'Active' },
        { id: 12, user_id: 1, title: 'Paused fitness goal', status: 'Paused' },
        { id: 20, user_id: 2, title: 'Other goal', status: 'Active' }
      ],
      routines: [
        {
          id: 100,
          goal_id: 10,
          user_id: 1,
          name: 'Morning reading session',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']),
          weekly_target: 5,
          preferred_time: '7:30 AM',
          expected_minutes: 20,
          minimum_effort: '5 min / 2 pages',
          status: 'Active'
        },
        {
          id: 101,
          goal_id: 11,
          user_id: 1,
          name: 'AWS study block',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Tue', 'Thu']),
          weekly_target: 2,
          preferred_time: '5:30 PM',
          expected_minutes: 45,
          minimum_effort: '15 min flashcards',
          status: 'Active'
        },
        {
          id: 102,
          goal_id: 10,
          user_id: 1,
          name: 'Weekend review',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Sat', 'Sun']),
          weekly_target: 2,
          preferred_time: '10:00 AM',
          expected_minutes: 30,
          minimum_effort: '5 min notes',
          status: 'Active'
        },
        {
          id: 103,
          goal_id: 12,
          user_id: 1,
          name: 'Paused workout',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Tue']),
          weekly_target: 1,
          preferred_time: '12:00 PM',
          expected_minutes: 35,
          minimum_effort: '10 min stretch',
          status: 'Active'
        }
      ],
      occurrences: [
        // Mon Dec 7 completed (keeps streak at 1+ before today)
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
        }
      ]
    });

    app = createApp({ db, config: testConfig, nowProvider: fixedNow });
  });

  async function loginAs(email) {
    const res = await request(app).post('/api/auth/login').send({ email, password: 'Pass1234' });
    return res.headers['set-cookie'];
  }

  it('requires authentication on /api/today and check-in endpoints', async () => {
    const r1 = await request(app).get('/api/today');
    assert.equal(r1.status, 401);

    const r2 = await request(app).post('/api/commitments/1/checkin').send({ action: 'complete' });
    assert.equal(r2.status, 401);
  });

  it('generates Pending and Upcoming commitments for today, ignores rest/paused routines, and computes accurate counts', async () => {
    const cookie = await loginAs('alex@example.com');
    const res = await request(app).get('/api/today').set('Cookie', cookie);

    assert.equal(res.status, 200);
    assert.equal(res.body.date, '2026-12-08');
    // Only Morning reading (7:30 AM -> Pending at 1:00 PM) and AWS study (5:30 PM -> Upcoming at 1:00 PM)
    assert.equal(res.body.commitments.length, 2);
    assert.equal(res.body.commitments[0].status, 'Pending');
    assert.equal(res.body.commitments[1].status, 'Upcoming');

    assert.equal(res.body.summary.total, 2);
    assert.equal(res.body.summary.pending, 1);
    assert.equal(res.body.summary.upcoming, 1);
    assert.equal(res.body.summary.remaining, 2);
    assert.equal(res.body.summary.completedTotal, 0);
    assert.equal(res.body.streaks.current, 1);
  });

  it('handles complete, minimum, partial, skip, and duplicate prevention cleanly', async () => {
    const cookie = await loginAs('alex@example.com');
    const init = await request(app).get('/api/today').set('Cookie', cookie);
    const [occ1, occ2] = init.body.commitments;

    // Complete occ1
    const c1 = await request(app)
      .post(`/api/commitments/${occ1.id}/checkin`)
      .set('Cookie', cookie)
      .send({ action: 'complete' });
    assert.equal(c1.status, 200);
    assert.equal(c1.body.occurrence.status, 'Completed');

    // Duplicate complete is rejected with 409
    const dup = await request(app)
      .post(`/api/commitments/${occ1.id}/checkin`)
      .set('Cookie', cookie)
      .send({ action: 'complete' });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'DUPLICATE_CHECKIN');

    // Partial requires non-empty detail
    const badPartial = await request(app)
      .post(`/api/commitments/${occ2.id}/checkin`)
      .set('Cookie', cookie)
      .send({ action: 'partial', partialDetail: '   ' });
    assert.equal(badPartial.status, 400);

    // Log partial on occ2, then adjust to minimum
    const p2 = await request(app)
      .post(`/api/commitments/${occ2.id}/checkin`)
      .set('Cookie', cookie)
      .send({ action: 'partial', partialDetail: '15 of 45 min' });
    assert.equal(p2.status, 200);
    assert.equal(p2.body.occurrence.status, 'Partially completed');

    const m2 = await request(app)
      .post(`/api/commitments/${occ2.id}/checkin`)
      .set('Cookie', cookie)
      .send({ action: 'minimum' });
    assert.equal(m2.status, 200);
    assert.equal(m2.body.occurrence.status, 'Minimum completed');

    const after = await request(app).get('/api/today').set('Cookie', cookie);
    assert.equal(after.body.summary.completed, 1);
    assert.equal(after.body.summary.minimumCompleted, 1);
    assert.equal(after.body.summary.completedTotal, 2);
    assert.equal(after.body.summary.remaining, 0);
    // Streak advances to 2 scheduled days (Mon + Tue)
    assert.equal(after.body.streaks.current, 2);
  });

  it('preserves original record when rescheduling and enforces ownership', async () => {
    const cookie = await loginAs('alex@example.com');
    const otherCookie = await loginAs('other@example.com');

    const init = await request(app).get('/api/today').set('Cookie', cookie);
    const occ1 = init.body.commitments[0];

    // Other user cannot check in on Alex's commitment
    const hijack = await request(app)
      .post(`/api/commitments/${occ1.id}/checkin`)
      .set('Cookie', otherCookie)
      .send({ action: 'complete' });
    assert.equal(hijack.status, 404);

    // Reschedule occ1 to Thu Dec 10
    const resched = await request(app)
      .post(`/api/commitments/${occ1.id}/checkin`)
      .set('Cookie', cookie)
      .send({
        action: 'reschedule',
        rescheduleDate: '2026-12-10',
        rescheduleTime: '9:00 AM'
      });
    assert.equal(resched.status, 200);
    assert.equal(resched.body.occurrence.status, 'Rescheduled');
    assert.equal(resched.body.occurrence.rescheduledToDate, '2026-12-10');

    // Original remains 'Rescheduled', child created on Dec 10
    const child = db.occurrences.find((o) => o.parent_occurrence_id === occ1.id);
    assert.ok(child);
    assert.equal(child.scheduled_date, '2026-12-10');
    assert.equal(child.status, 'Upcoming');

    // Re-checking in on the original Rescheduled occurrence is blocked
    const reCheck = await request(app)
      .post(`/api/commitments/${occ1.id}/checkin`)
      .set('Cookie', cookie)
      .send({ action: 'complete' });
    assert.equal(reCheck.status, 409);
    assert.equal(reCheck.body.error.code, 'ALREADY_RESCHEDULED');
  });

  it('rolls over past unlogged items to Missed, recommends recovery, and applies Pause/Adjust/Resume without deleting history', async () => {
    // Seed 2 missed past days to trigger recovery recommendation
    db.occurrences.length = 0;
    db.occurrences.push(
      {
        id: 50,
        routine_id: 100,
        goal_id: 10,
        user_id: 1,
        scheduled_date: '2026-12-03',
        scheduled_time: '7:30 AM',
        expected_minutes: 20,
        status: 'Completed',
        reschedule_count: 0
      },
      {
        id: 51,
        routine_id: 100,
        goal_id: 10,
        user_id: 1,
        scheduled_date: '2026-12-04',
        scheduled_time: '7:30 AM',
        expected_minutes: 20,
        status: 'Pending',
        reschedule_count: 0
      },
      {
        id: 52,
        routine_id: 100,
        goal_id: 10,
        user_id: 1,
        scheduled_date: '2026-12-07',
        scheduled_time: '7:30 AM',
        expected_minutes: 20,
        status: 'Pending',
        reschedule_count: 0
      }
    );

    const cookie = await loginAs('alex@example.com');
    const dash = await request(app).get('/api/today').set('Cookie', cookie);

    assert.equal(dash.status, 200);
    // Past Pending rolled over to Missed
    assert.equal(db.occurrences.find((o) => o.id === 51).status, 'Missed');
    assert.equal(db.occurrences.find((o) => o.id === 52).status, 'Missed');
    assert.equal(dash.body.recovery.recommended, true);
    assert.ok(dash.body.recovery.daysAway >= 2);

    // Apply recovery: pause routine 101, adjust routine 100 to 15 min
    const recRes = await request(app)
      .post('/api/today/recovery')
      .set('Cookie', cookie)
      .send({
        decisions: [
          { routineId: 101, decision: 'pause' },
          { routineId: 100, decision: 'adjust', expectedMinutes: 15, preferredTime: '8:00 AM' }
        ]
      });
    assert.equal(recRes.status, 200);
    assert.equal(db.routines.find((r) => r.id === 101).status, 'Paused');
    assert.equal(db.routines.find((r) => r.id === 100).expected_minutes, 15);
    // Past history records remain preserved
    assert.equal(db.occurrences.find((o) => o.id === 50).status, 'Completed');

    const afterRec = await request(app).get('/api/today').set('Cookie', cookie);
    assert.equal(afterRec.body.recovery.recommended, false);
    // Paused routine 101 was removed from today's unlogged queue
    assert.equal(afterRec.body.commitments.length, 1);
    assert.equal(afterRec.body.commitments[0].expectedMinutes, 15);
  });

  it('enforces routine allow_minimum = 0 across Today payload and check-in endpoint', async () => {
    db.routines[0].allow_minimum = 0;
    const cookie = await loginAs('alex@example.com');
    const dash = await request(app).get('/api/today').set('Cookie', cookie);
    assert.equal(dash.status, 200);
    const occ = dash.body.commitments[0];
    assert.equal(occ.minimumAllowed, false);

    const minRes = await request(app)
      .post(`/api/commitments/${occ.id}/checkin`)
      .set('Cookie', cookie)
      .send({ action: 'minimum' });
    assert.equal(minRes.status, 400);
    assert.equal(minRes.body.error.code, 'MINIMUM_NOT_ALLOWED');
  });
});
