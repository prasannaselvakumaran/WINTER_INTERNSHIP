import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createAdminMockDb({
  users = [],
  goals = [],
  routines = [],
  occurrences = [],
  circles = [],
  memberships = [],
  reports = [],
  auditLogs = []
}) {
  const sessions = [];
  const state = {
    users: users.map((u) => ({ ...u })),
    goals: goals.map((g) => ({ ...g })),
    routines: routines.map((r) => ({ ...r })),
    occurrences: occurrences.map((o) => ({ ...o })),
    circles: circles.map((c) => ({ ...c })),
    memberships: memberships.map((m) => ({ ...m })),
    reports: reports.map((r) => ({ ...r })),
    auditLogs: auditLogs.map((a) => ({ ...a }))
  };

  const dbApi = {
    state,
    sessions,
    async healthCheck() {},
    async withTransaction(fn) {
      return fn({ query: dbApi.query });
    },
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      // Auth & sessions
      if (normalized.startsWith('SELECT id, full_name, email, password_hash')) {
        const [email] = params;
        return state.users.filter((u) => u.email === email).slice(0, 1);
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
        const user = state.users.find((u) => u.id === session.user_id);
        return user ? [user] : [];
      }

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ?')) {
        const [userId] = params;
        let count = 0;
        for (const s of sessions) {
          if (s.user_id === userId && s.revoked_at === null) {
            s.revoked_at = new Date().toISOString();
            count += 1;
          }
        }
        return { affectedRows: count };
      }

      // Overview
      if (normalized === 'SELECT id, role, status, created_at FROM users') {
        return state.users.map((u) => ({
          id: u.id,
          role: u.role,
          status: u.status,
          created_at: u.created_at
        }));
      }

      if (normalized.startsWith('SELECT DISTINCT user_id FROM activity_occurrences WHERE scheduled_date BETWEEN ? AND ?')) {
        const [startIso, endIso] = params;
        const seen = new Set();
        const rows = [];
        for (const o of state.occurrences) {
          if (o.scheduled_date >= startIso && o.scheduled_date <= endIso && !seen.has(o.user_id)) {
            seen.add(o.user_id);
            rows.push({ user_id: o.user_id });
          }
        }
        return rows;
      }

      if (normalized.startsWith('SELECT id, name, objective, challenge_title, challenge_rules, challenge_start_date, challenge_end_date, status FROM circles')) {
        return [...state.circles].reverse();
      }

      if (normalized.startsWith('SELECT cr.*, c.name AS circle_name, ru.full_name AS reporter_name')) {
        return [...state.reports]
          .sort((a, b) => b.id - a.id)
          .map((r) => {
            const c = state.circles.find((x) => x.id === r.circle_id);
            const ru = state.users.find((u) => u.id === r.reporter_id);
            const tu = state.users.find((u) => u.id === r.reported_user_id);
            const rv = state.users.find((u) => u.id === r.reviewed_by);
            return {
              ...r,
              circle_name: c?.name || 'Circle',
              reporter_name: ru?.full_name || 'Member',
              reported_user_name: tu?.full_name || null,
              reviewed_by_name: rv?.full_name || null
            };
          });
      }

      if (normalized.startsWith('SELECT al.*, u.full_name AS admin_name FROM admin_audit_logs al')) {
        return [...state.auditLogs]
          .sort((a, b) => b.id - a.id)
          .map((a) => {
            const adm = state.users.find((u) => u.id === a.admin_user_id);
            return {
              ...a,
              admin_name: adm?.full_name || 'Administrator'
            };
          });
      }

      // Users list & details
      if (normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed, created_at FROM users')) {
        return [...state.users].sort((a, b) => b.id - a.id);
      }

      if (normalized.startsWith('SELECT user_id, circle_id FROM circle_memberships WHERE status = \'Active\'')) {
        return state.memberships.filter((m) => m.status === 'Active');
      }

      if (normalized.startsWith('SELECT user_id, scheduled_date FROM activity_occurrences')) {
        return [...state.occurrences].sort((a, b) => (b.scheduled_date || '').localeCompare(a.scheduled_date || ''));
      }

      if (normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed, timezone, date_format, created_at FROM users WHERE id = ?')) {
        const [userId] = params;
        return state.users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT id, status FROM goals WHERE user_id = ?')) {
        const [userId] = params;
        return state.goals.filter((g) => g.user_id === userId).map((g) => ({ id: g.id, status: g.status }));
      }

      if (normalized.startsWith('SELECT id FROM routines WHERE user_id = ?')) {
        const [userId] = params;
        return state.routines.filter((r) => r.user_id === userId).map((r) => ({ id: r.id }));
      }

      if (normalized.startsWith('SELECT cm.circle_id, cm.role, cm.status, c.name AS circle_name, c.status AS circle_status FROM circle_memberships cm')) {
        const [userId] = params;
        return state.memberships
          .filter((m) => m.user_id === userId && m.status === 'Active')
          .map((m) => {
            const c = state.circles.find((x) => x.id === m.circle_id);
            return {
              circle_id: m.circle_id,
              role: m.role,
              status: m.status,
              circle_name: c?.name || 'Circle',
              circle_status: c?.status || 'Active'
            };
          });
      }

      if (normalized.startsWith('SELECT id FROM user_sessions WHERE user_id = ?')) {
        const [userId] = params;
        return sessions.filter((s) => s.user_id === userId && s.revoked_at === null);
      }

      if (normalized.startsWith('SELECT id FROM circle_reports WHERE reported_user_id = ?')) {
        const [userId] = params;
        return state.reports.filter((r) => r.reported_user_id === userId).map((r) => ({ id: r.id }));
      }

      if (normalized.startsWith('SELECT scheduled_date FROM activity_occurrences WHERE user_id = ?')) {
        const [userId] = params;
        return state.occurrences
          .filter((o) => o.user_id === userId)
          .sort((a, b) => (b.scheduled_date || '').localeCompare(a.scheduled_date || ''))
          .slice(0, 1)
          .map((o) => ({ scheduled_date: o.scheduled_date }));
      }

      // User status mutation
      if (normalized.startsWith('SELECT id, full_name, email, role, status FROM users WHERE id = ? LIMIT 1 FOR UPDATE')) {
        const [userId] = params;
        return state.users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('UPDATE users SET status = ? WHERE id = ?')) {
        const [status, userId] = params;
        const u = state.users.find((x) => x.id === userId);
        if (u) u.status = status;
        return { affectedRows: u ? 1 : 0 };
      }

      // Circle queries & mutation
      if (normalized.startsWith('SELECT id, name, objective, challenge_title, challenge_rules, status, created_at FROM circles')) {
        return [...state.circles].sort((a, b) => b.id - a.id);
      }

      if (normalized.startsWith('SELECT circle_id, role FROM circle_memberships WHERE status = \'Active\'')) {
        return state.memberships.filter((m) => m.status === 'Active');
      }

      if (normalized.startsWith('SELECT circle_id, reason FROM circle_reports WHERE status = \'Pending\'')) {
        return state.reports.filter((r) => r.status === 'Pending');
      }

      if (normalized.startsWith('SELECT id, name, status FROM circles WHERE id = ? LIMIT 1 FOR UPDATE')) {
        const [circleId] = params;
        return state.circles.filter((c) => c.id === circleId).slice(0, 1);
      }

      if (normalized.startsWith('UPDATE circles SET status = ? WHERE id = ?')) {
        const [status, circleId] = params;
        const c = state.circles.find((x) => x.id === circleId);
        if (c) c.status = status;
        return { affectedRows: c ? 1 : 0 };
      }

      // Moderation decision
      if (normalized.startsWith('SELECT cr.*, c.name AS circle_name FROM circle_reports cr')) {
        const [reportId] = params;
        const r = state.reports.find((x) => x.id === reportId);
        if (!r) return [];
        const c = state.circles.find((x) => x.id === r.circle_id);
        return [{ ...r, circle_name: c?.name || 'Circle' }];
      }

      if (normalized.startsWith('UPDATE circle_reports SET status = ?, moderation_note = ?, reviewed_by = ?')) {
        const [status, moderationNote, reviewedBy, reportId] = params;
        const r = state.reports.find((x) => x.id === reportId);
        if (r) {
          r.status = status;
          r.moderation_note = moderationNote;
          r.reviewed_by = reviewedBy;
          r.reviewed_at = new Date().toISOString();
        }
        return { affectedRows: r ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE circles SET status = \'Restricted\' WHERE id = ? AND status = \'Active\'')) {
        const [circleId] = params;
        const c = state.circles.find((x) => x.id === circleId && x.status === 'Active');
        if (c) c.status = 'Restricted';
        return { affectedRows: c ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO admin_audit_logs')) {
        const targetTypeMatch = normalized.match(/VALUES \(\?, \?, \?, '([^']+)', \?, \?, \?\)/);
        const targetType = targetTypeMatch ? targetTypeMatch[1] : 'user';
        const [adminUserId, adminRole, action, targetId, targetSummary, reason] = params;
        const id = state.auditLogs.length + 1;
        state.auditLogs.push({
          id,
          admin_user_id: adminUserId,
          admin_role: adminRole,
          action,
          target_type: targetType,
          target_id: targetId,
          target_summary: targetSummary,
          reason,
          created_at: new Date().toISOString()
        });
        return { insertId: id };
      }

      throw new Error(`Unhandled SQL in admin test mock: ${normalized}`);
    }
  };

  return dbApi;
}

describe('GoalSync Admin Dashboard API & RBAC', () => {
  let db;
  let app;
  let config;
  const fixedNow = () => new Date('2026-12-09T12:00:00Z');

  beforeEach(async () => {
    const hash = await bcrypt.hash('Passw0rd123!', 4);
    db = createAdminMockDb({
      users: [
        {
          id: 1,
          full_name: 'Nadia Admin',
          email: 'super@goalsync.test',
          password_hash: hash,
          role: 'SUPER_ADMIN',
          status: 'Active',
          onboarding_completed: 1,
          timezone: 'UTC',
          date_format: 'MMM D, YYYY',
          created_at: '2026-12-05T10:00:00Z'
        },
        {
          id: 2,
          full_name: 'Sam Moderator',
          email: 'mod@goalsync.test',
          password_hash: hash,
          role: 'MODERATOR',
          status: 'Active',
          onboarding_completed: 1,
          timezone: 'UTC',
          date_format: 'MMM D, YYYY',
          created_at: '2026-12-06T10:00:00Z'
        },
        {
          id: 3,
          full_name: 'Riley Support',
          email: 'support@goalsync.test',
          password_hash: hash,
          role: 'SUPPORT',
          status: 'Active',
          onboarding_completed: 1,
          timezone: 'UTC',
          date_format: 'MMM D, YYYY',
          created_at: '2026-12-07T10:00:00Z'
        },
        {
          id: 4,
          full_name: 'Alex Member',
          email: 'alex@goalsync.test',
          password_hash: hash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1,
          timezone: 'America/New_York',
          date_format: 'MMM D, YYYY',
          created_at: '2026-12-08T10:00:00Z'
        },
        {
          id: 5,
          full_name: 'Jordan Reporter',
          email: 'jordan@goalsync.test',
          password_hash: hash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1,
          timezone: 'UTC',
          date_format: 'MMM D, YYYY',
          created_at: '2026-11-15T10:00:00Z'
        }
      ],
      goals: [
        {
          id: 10,
          user_id: 4,
          title: 'Private Health Reflection Goal',
          description: 'Sensitive private health context never exposed to admin',
          status: 'Active'
        }
      ],
      routines: [{ id: 20, user_id: 4, goal_id: 10, name: 'Private Stretch', status: 'Active' }],
      occurrences: [
        {
          id: 30,
          user_id: 4,
          routine_id: 20,
          scheduled_date: '2026-12-09',
          status: 'Skipped',
          skip_reason: 'Private personal medical reason',
          notes: 'Secret journal reflection text'
        }
      ],
      circles: [
        {
          id: 100,
          name: 'Morning Accountability Circle',
          objective: 'Build consistent dawn focus routines.',
          challenge_title: '14-Day Sunrise Focus',
          challenge_rules: 'Log 20m daily',
          challenge_start_date: '2026-12-01',
          challenge_end_date: '2026-12-14',
          status: 'Active',
          created_at: '2026-12-01T08:00:00Z'
        }
      ],
      memberships: [
        { id: 1, circle_id: 100, user_id: 4, role: 'Member', status: 'Active' },
        { id: 2, circle_id: 100, user_id: 5, role: 'CREATOR', status: 'Active' }
      ],
      reports: [
        {
          id: 200,
          circle_id: 100,
          reporter_id: 5,
          reported_user_id: 4,
          reason: 'Spam',
          details: 'Posted unrelated links in circle update.',
          status: 'Pending',
          created_at: '2026-12-09T09:00:00Z'
        }
      ]
    });

    config = loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: 'admin_test_secret_key_with_sufficient_entropy_1234',
      SESSION_TTL_HOURS: '24'
    });

    app = createApp({ db, config, nowProvider: fixedNow });
  });

  async function loginAgent(email) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password: 'Passw0rd123!' });
    assert.equal(res.status, 200);
    return agent;
  }

  it('rejects unauthenticated with 401 and normal USER with 403 on all admin routes', async () => {
    const unauth = await request(app).get('/api/admin/overview');
    assert.equal(unauth.status, 401);

    const userAgent = await loginAgent('alex@goalsync.test');
    const endpoints = [
      ['get', '/api/admin/access-check'],
      ['get', '/api/admin/overview'],
      ['get', '/api/admin/users'],
      ['get', '/api/admin/users/4'],
      ['get', '/api/admin/circles'],
      ['get', '/api/admin/reports'],
      ['get', '/api/admin/activity']
    ];
    for (const [method, url] of endpoints) {
      const r = await userAgent[method](url);
      assert.equal(r.status, 403, `Expected 403 on ${url}`);
    }

    const mutateAttempt = await userAgent.patch('/api/admin/users/5/status').send({
      status: 'Suspended',
      reason: 'Unauthorized promotion test'
    });
    assert.equal(mutateAttempt.status, 403);
  });

  it('enforces SUPPORT read-only permissions and MODERATOR action boundaries', async () => {
    const supportAgent = await loginAgent('support@goalsync.test');
    const overview = await supportAgent.get('/api/admin/overview');
    assert.equal(overview.status, 200);
    assert.equal(overview.body.admin.permissions.role, 'SUPPORT');
    assert.equal(overview.body.admin.permissions.canSuspendUsers, false);
    assert.equal(overview.body.admin.permissions.canModerateReports, false);
    assert.equal(overview.body.admin.permissions.privateNotesExposed, false);

    assert.equal(
      (await supportAgent.patch('/api/admin/users/4/status').send({ status: 'Suspended', reason: 'Test' })).status,
      403
    );
    assert.equal(
      (await supportAgent.patch('/api/admin/circles/100/status').send({ status: 'Restricted', reason: 'Test' })).status,
      403
    );
    assert.equal(
      (await supportAgent.post('/api/admin/reports/200/decision').send({ decision: 'resolve', reason: 'Test' })).status,
      403
    );

    const modAgent = await loginAgent('mod@goalsync.test');
    assert.equal(
      (await modAgent.patch('/api/admin/users/4/status').send({ status: 'Suspended', reason: 'Mod cannot suspend' })).status,
      403
    );

    const dec = await modAgent.post('/api/admin/reports/200/decision').send({
      decision: 'resolve',
      reason: 'Removed repetitive spam',
      restrictCircle: true
    });
    assert.equal(dec.status, 200);
    assert.equal(dec.body.status, 'Resolved');
    assert.equal(db.state.circles.find((c) => c.id === 100).status, 'Restricted');

    // Duplicate moderation review blocked cleanly with 409
    const dupDec = await modAgent.post('/api/admin/reports/200/decision').send({
      decision: 'dismiss',
      reason: 'Duplicate attempt'
    });
    assert.equal(dupDec.status, 409);

    // Moderator can restore circle
    const restoreCircle = await modAgent.patch('/api/admin/circles/100/status').send({
      status: 'Active',
      reason: 'Organizer cleared spam'
    });
    assert.equal(restoreCircle.status, 200);
    assert.equal(db.state.circles.find((c) => c.id === 100).status, 'Active');
  });

  it('allows SUPER_ADMIN user management, revokes suspended sessions immediately, prevents self-suspension, and protects private data', async () => {
    const memberAgent = await loginAgent('alex@goalsync.test');
    const beforeCheck = await memberAgent.get('/api/auth/me');
    assert.equal(beforeCheck.status, 200);

    const superAgent = await loginAgent('super@goalsync.test');

    // Overview metrics reflect real records
    const overview = await superAgent.get('/api/admin/overview');
    assert.equal(overview.status, 200);
    assert.equal(overview.body.metrics.totalUsers, 5);
    assert.equal(overview.body.metrics.activeAccounts, 5);
    assert.equal(overview.body.metrics.suspendedAccounts, 0);
    assert.equal(overview.body.metrics.activeUsers7d, 1);
    assert.equal(overview.body.metrics.newRegistrations7d, 4);
    assert.equal(overview.body.metrics.activeCircles, 1);
    assert.equal(overview.body.metrics.pendingReports, 1);

    // User search and safe details exclude passwords, private goal text, skip reasons, and reflections
    const userSearch = await superAgent.get('/api/admin/users?search=alex&status=Active');
    assert.equal(userSearch.status, 200);
    assert.equal(userSearch.body.users.length, 1);
    assert.equal(userSearch.body.users[0].id, 4);

    const details = await superAgent.get('/api/admin/users/4');
    assert.equal(details.status, 200);
    const serialized = JSON.stringify(details.body);
    assert.equal(details.body.user.goalsCount, 1);
    assert.equal(details.body.user.activeGoalsCount, 1);
    assert.equal(details.body.user.circles[0].name, 'Morning Accountability Circle');
    assert.equal(serialized.includes('password_hash'), false);
    assert.equal(serialized.includes('Private Health Reflection Goal'), false);
    assert.equal(serialized.includes('Private personal medical reason'), false);
    assert.equal(serialized.includes('Secret journal reflection text'), false);

    // Cannot suspend self
    const selfSuspend = await superAgent.patch('/api/admin/users/1/status').send({
      status: 'Suspended',
      reason: 'Self lockout test'
    });
    assert.equal(selfSuspend.status, 400);

    // Suspend user 4 -> revokes active session immediately, blocks login, and ignores spoofed role body
    const suspend = await superAgent.patch('/api/admin/users/4/status').send({
      status: 'Suspended',
      reason: 'Repeated policy breach',
      role: 'SUPER_ADMIN'
    });
    assert.equal(suspend.status, 200);
    assert.equal(suspend.body.user.status, 'Suspended');
    assert.equal(suspend.body.user.role, 'USER');
    assert.equal(db.state.users.find((u) => u.id === 4).role, 'USER');

    const afterRevoke = await memberAgent.get('/api/auth/me');
    assert.equal(afterRevoke.status, 401);

    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'alex@goalsync.test',
      password: 'Passw0rd123!'
    });
    assert.equal(blockedLogin.status, 403);

    // Restore user 4 -> login succeeds again
    const restore = await superAgent.patch('/api/admin/users/4/status').send({
      status: 'Active',
      reason: 'Appeal approved'
    });
    assert.equal(restore.status, 200);
    const reopenedAgent = await loginAgent('alex@goalsync.test');
    assert.equal((await reopenedAgent.get('/api/auth/me')).status, 200);

    // Circle search and Activity audit log filtering
    const circleFilter = await superAgent.get('/api/admin/circles?search=Sunrise&status=All');
    assert.equal(circleFilter.status, 200);
    assert.equal(circleFilter.body.circles.length, 1);
    assert.equal(circleFilter.body.circles[0].moderatorCount, 1);

    const logsRes = await superAgent.get('/api/admin/activity?targetType=user&search=Appeal');
    assert.equal(logsRes.status, 200);
    assert.equal(logsRes.body.logs.length, 1);
    assert.equal(logsRes.body.logs[0].action, 'Restored account');
  });
});
