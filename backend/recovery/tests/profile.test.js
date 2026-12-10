import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createProfileMockDb({
  users = [],
  goals = [],
  routines = [],
  occurrences = [],
  reflections = [],
  circles = [],
  memberships = [],
  partners = []
}) {
  const sessions = [];
  const historyEvents = [];
  const resetTokens = [];

  const dbApi = {
    users: users.map((u) => ({ ...u })),
    sessions,
    goals: goals.map((g) => ({ ...g })),
    routines: routines.map((r) => ({ ...r })),
    occurrences: occurrences.map((o) => ({ ...o })),
    reflections: reflections.map((r) => ({ ...r })),
    circles: circles.map((c) => ({ ...c })),
    memberships: memberships.map((m) => ({ ...m })),
    partners: partners.map((p) => ({ ...p })),
    historyEvents,
    resetTokens,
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
          user_agent: userAgent || 'Chrome Test',
          ip_address: ipAddress || '127.0.0.1',
          revoked_at: null,
          expires_at: expiresAt,
          created_at: '2026-12-09T03:00:00.000Z'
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

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP() WHERE token_jti = ?')) {
        const [jti] = params;
        const s = sessions.find((x) => x.token_jti === jti && x.revoked_at === null);
        if (s) s.revoked_at = '2026-12-09T03:10:00Z';
        return { affectedRows: s ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND token_jti != ?')) {
        const [userId, currentJti] = params;
        let count = 0;
        for (const s of sessions) {
          if (s.user_id === userId && s.token_jti !== currentJti && s.revoked_at === null) {
            s.revoked_at = '2026-12-09T03:10:00Z';
            count += 1;
          }
        }
        return { affectedRows: count };
      }

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL')) {
        const [userId] = params;
        let count = 0;
        for (const s of sessions) {
          if (s.user_id === userId && s.revoked_at === null) {
            s.revoked_at = '2026-12-09T03:10:00Z';
            count += 1;
          }
        }
        return { affectedRows: count };
      }

      if (normalized.startsWith('SELECT id, token_jti, user_agent, ip_address')) {
        const [userId] = params;
        return sessions
          .filter((s) => s.user_id === userId && s.revoked_at === null)
          .reverse();
      }

      if (normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed, timezone')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT id, password_hash, status FROM users WHERE id = ?')) {
        const [userId] = params;
        return dbApi.users
          .filter((u) => u.id === userId)
          .map((u) => ({ id: u.id, password_hash: u.password_hash, status: u.status }));
      }

      if (normalized.startsWith('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')) {
        const [email, userId] = params;
        return dbApi.users
          .filter((u) => u.email.toLowerCase() === email.toLowerCase() && u.id !== userId)
          .map((u) => ({ id: u.id }));
      }

      if (normalized.startsWith('UPDATE users SET full_name = ?, email = ? WHERE id = ?')) {
        const [fullName, email, userId] = params;
        const u = dbApi.users.find((x) => x.id === userId);
        if (u) {
          u.full_name = fullName;
          u.email = email;
        }
        return { affectedRows: u ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE users SET timezone = ?, date_format = ?, reminder_preference = ?')) {
        const [tz, fmt, rem, userId] = params;
        const u = dbApi.users.find((x) => x.id === userId);
        if (u) {
          u.timezone = tz;
          u.date_format = fmt;
          u.reminder_preference = rem;
        }
        return { affectedRows: u ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE users SET notify_upcoming = ?')) {
        const [up, miss, wk, pt, cr, userId] = params;
        const u = dbApi.users.find((x) => x.id === userId);
        if (u) {
          u.notify_upcoming = up;
          u.notify_missed = miss;
          u.notify_weekly = wk;
          u.notify_partner = pt;
          u.notify_circles = cr;
        }
        return { affectedRows: u ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE users SET privacy_visibility = ?, privacy_progress_level = ?')) {
        const [vis, lvl, userId] = params;
        const u = dbApi.users.find((x) => x.id === userId);
        if (u) {
          u.privacy_visibility = vis;
          u.privacy_progress_level = lvl;
        }
        return { affectedRows: u ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE users SET password_hash = ? WHERE id = ?')) {
        const [hash, userId] = params;
        const u = dbApi.users.find((x) => x.id === userId);
        if (u) u.password_hash = hash;
        return { affectedRows: u ? 1 : 0 };
      }

      if (normalized.startsWith("UPDATE users SET full_name = 'Deleted User'")) {
        const [anonEmail, userId] = params;
        const u = dbApi.users.find((x) => x.id === userId);
        if (u) {
          u.full_name = 'Deleted User';
          u.email = anonEmail;
          u.status = 'Deleted';
        }
        return { affectedRows: u ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT id, full_name, email, last_recovery_ack_date, timezone FROM users')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT id, full_name, email FROM users WHERE id = ?')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).slice(0, 1);
      }

      // Export & cleanup queries
      if (normalized.startsWith('SELECT id, title, description')) {
        const [userId] = params;
        return dbApi.goals.filter((g) => g.user_id === userId);
      }
      if (normalized.startsWith('SELECT id, goal_id, name')) {
        const [userId] = params;
        return dbApi.routines.filter((r) => r.user_id === userId);
      }
      if (normalized.startsWith('SELECT id, routine_id, goal_id, scheduled_date, scheduled_time')) {
        const [userId] = params;
        return dbApi.occurrences.filter((o) => o.user_id === userId);
      }
      if (normalized.startsWith('SELECT week_start_date')) {
        const [userId] = params;
        return dbApi.reflections.filter((r) => r.user_id === userId);
      }

      if (normalized.startsWith('DELETE FROM accountability_partners WHERE user_id = ? OR partner_user_id = ?')) {
        const [u1, u2] = params;
        for (let i = dbApi.partners.length - 1; i >= 0; i -= 1) {
          if (dbApi.partners[i].user_id === u1 || dbApi.partners[i].partner_user_id === u2) {
            dbApi.partners.splice(i, 1);
          }
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('SELECT cm.circle_id FROM circle_memberships cm')) {
        const [userId] = params;
        return dbApi.memberships
          .filter((m) => m.user_id === userId && m.status === 'Active' && m.role === 'CREATOR')
          .map((m) => ({ circle_id: m.circle_id }));
      }

      if (normalized.startsWith('SELECT id, user_id FROM circle_memberships WHERE circle_id = ? AND user_id != ?')) {
        const [cid, uid] = params;
        return dbApi.memberships
          .filter((m) => m.circle_id === cid && m.user_id !== uid && m.status === 'Active')
          .map((m) => ({ id: m.id, user_id: m.user_id }));
      }

      if (normalized.startsWith("UPDATE circle_memberships SET role = 'CREATOR'")) {
        const [mid] = params;
        const m = dbApi.memberships.find((x) => x.id === mid);
        if (m) m.role = 'CREATOR';
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('UPDATE circles SET creator_id = ?')) {
        const [cidUser, cid] = params;
        const c = dbApi.circles.find((x) => x.id === cid);
        if (c) c.creator_id = cidUser;
        return { affectedRows: 1 };
      }

      if (normalized.startsWith("UPDATE circles SET status = 'Archived'")) {
        const [cid] = params;
        const c = dbApi.circles.find((x) => x.id === cid);
        if (c) c.status = 'Archived';
        return { affectedRows: 1 };
      }

      if (normalized.startsWith("UPDATE circle_memberships SET status = 'Removed'")) {
        const [linked, userId] = params;
        for (const m of dbApi.memberships) {
          if (m.user_id === userId && m.status === 'Active') {
            m.status = 'Removed';
            m.share_routine_status = 0;
            m.share_goal_title = 0;
            m.linked_routine_ids = linked;
          }
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('DELETE FROM weekly_reflections')) {
        const [uid] = params;
        for (let i = dbApi.reflections.length - 1; i >= 0; i -= 1) {
          if (dbApi.reflections[i].user_id === uid) dbApi.reflections.splice(i, 1);
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('DELETE FROM password_reset_tokens')) {
        return { affectedRows: 0 };
      }

      if (normalized.startsWith('DELETE FROM goals WHERE user_id = ?')) {
        const [uid] = params;
        for (let i = dbApi.goals.length - 1; i >= 0; i -= 1) {
          if (dbApi.goals[i].user_id === uid) dbApi.goals.splice(i, 1);
        }
        for (let i = dbApi.routines.length - 1; i >= 0; i -= 1) {
          if (dbApi.routines[i].user_id === uid) dbApi.routines.splice(i, 1);
        }
        for (let i = dbApi.occurrences.length - 1; i >= 0; i -= 1) {
          if (dbApi.occurrences[i].user_id === uid) dbApi.occurrences.splice(i, 1);
        }
        return { affectedRows: 1 };
      }

      // Today + Circles integration queries
      if (normalized.startsWith('SELECT id, routine_id, goal_id, status, scheduled_date FROM activity_occurrences')) {
        const [userId, todayIso] = params;
        return dbApi.occurrences.filter(
          (o) =>
            o.user_id === userId &&
            o.scheduled_date < todayIso &&
            (o.status === 'Pending' || o.status === 'Upcoming')
        );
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
      if (normalized.startsWith('SELECT routine_id FROM activity_occurrences')) {
        const [uid, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === uid && o.scheduled_date === todayIso)
          .map((o) => ({ routine_id: o.routine_id }));
      }
      if (normalized.startsWith('SELECT routine_id, status FROM activity_occurrences')) {
        return [];
      }
      if (normalized.startsWith('INSERT INTO activity_occurrences')) {
        const [rid, gid, uid, sDate, sTime, mins, status] = params;
        const id = dbApi.occurrences.length + 1;
        dbApi.occurrences.push({
          id,
          routine_id: rid,
          goal_id: gid,
          user_id: uid,
          scheduled_date: sDate,
          scheduled_time: sTime,
          expected_minutes: mins,
          status
        });
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT ao.*, r.name AS routine_name')) {
        const [uid, todayIso] = params;
        return dbApi.occurrences
          .filter((o) => o.user_id === uid && o.scheduled_date === todayIso)
          .map((o) => {
            const r = dbApi.routines.find((x) => x.id === o.routine_id);
            const g = dbApi.goals.find((x) => x.id === o.goal_id);
            return { ...o, routine_name: r.name, minimum_effort: r.minimum_effort, goal_title: g.title };
          });
      }
      if (normalized.startsWith('SELECT id, routine_id, goal_id, scheduled_date, status, reschedule_count FROM activity_occurrences')) {
        return [];
      }

      // Circles queries for privacy enforcement tests
      if (normalized.startsWith('SELECT c.*, cm.role AS viewer_role')) {
        const [uid] = params;
        return dbApi.memberships
          .filter((m) => m.user_id === uid && m.status === 'Active')
          .map((m) => {
            const c = dbApi.circles.find((x) => x.id === m.circle_id && x.status === 'Active');
            return c
              ? {
                  ...c,
                  viewer_role: m.role,
                  share_routine_status: m.share_routine_status,
                  share_goal_title: m.share_goal_title,
                  linked_routine_ids: m.linked_routine_ids
                }
              : null;
          })
          .filter(Boolean);
      }
      if (normalized.startsWith('SELECT ci.id, ci.circle_id')) return [];
      if (normalized.startsWith('SELECT r.id, r.goal_id, r.name')) return [];
      if (normalized.startsWith('SELECT ap.partner_user_id')) {
        const [uid] = params;
        return dbApi.partners
          .filter((p) => p.user_id === uid)
          .map((p) => {
            const u = dbApi.users.find((x) => x.id === p.partner_user_id);
            const c = dbApi.circles.find((x) => x.id === p.circle_id && x.status === 'Active');
            return c
              ? { partner_user_id: p.partner_user_id, circle_id: p.circle_id, partner_name: u.full_name, circle_name: c.name }
              : null;
          })
          .filter(Boolean);
      }
      if (normalized.startsWith('SELECT cm.*, u.full_name')) {
        const idSet = new Set(params);
        return dbApi.memberships
          .filter((m) => idSet.has(m.circle_id) && m.status === 'Active')
          .map((m) => {
            const u = dbApi.users.find((x) => x.id === m.user_id);
            return {
              ...m,
              full_name: u.full_name,
              privacy_visibility: u.privacy_visibility,
              privacy_progress_level: u.privacy_progress_level
            };
          });
      }
      if (normalized.startsWith('SELECT id, goal_id, user_id, name')) {
        const userSet = new Set(params);
        return dbApi.routines.filter((r) => userSet.has(r.user_id) && r.status === 'Active');
      }
      if (normalized.startsWith('SELECT id, user_id, title FROM goals')) {
        const userSet = new Set(params);
        return dbApi.goals.filter((g) => userSet.has(g.user_id));
      }
      if (normalized.startsWith('SELECT id, routine_id, goal_id, user_id, scheduled_date, status FROM activity_occurrences')) {
        const userSet = new Set(params.slice(0, params.length - 2));
        return dbApi.occurrences.filter((o) => userSet.has(o.user_id));
      }
      if (normalized.startsWith('SELECT cu.*')) return [];

      throw new Error(`Unhandled SQL in profile mock DB: ${normalized}`);
    }
  };

  return dbApi;
}

describe('GoalSync Profile, Preferences, Privacy Enforcement & Account Deletion API', () => {
  // 2026-12-09T03:00:00Z -> Dec 8 19:00 in America/Los_Angeles (UTC-8), Dec 9 08:30 in Asia/Kolkata (UTC+5:30)
  const fixedNow = () => new Date('2026-12-09T03:00:00.000Z');
  const passwordHash = bcrypt.hashSync('Str0ng!Pass2026', 4);

  let config;
  let db;
  let app;

  beforeEach(() => {
    config = loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: 'test-only-secret-key-at-least-32-characters-long',
      BCRYPT_ROUNDS: '4'
    });
    db = createProfileMockDb({
      users: [
        {
          id: 1,
          full_name: 'Alex Rivera',
          email: 'alex@example.com',
          password_hash: passwordHash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1,
          timezone: 'UTC',
          date_format: 'MMM D, YYYY',
          reminder_preference: '15 minutes before activity',
          notify_upcoming: 1,
          notify_missed: 1,
          notify_weekly: 1,
          notify_partner: 1,
          notify_circles: 0,
          privacy_visibility: 'circles_and_partner',
          privacy_progress_level: 'status_and_routine',
          created_at: '2026-11-01T10:00:00.000Z'
        },
        {
          id: 2,
          full_name: 'Maya Chen',
          email: 'maya@example.com',
          password_hash: passwordHash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1,
          timezone: 'UTC',
          date_format: 'MMM D, YYYY',
          reminder_preference: '15 minutes before activity',
          notify_upcoming: 1,
          notify_missed: 1,
          notify_weekly: 1,
          notify_partner: 1,
          notify_circles: 0,
          privacy_visibility: 'circles_and_partner',
          privacy_progress_level: 'status_only',
          created_at: '2026-11-02T10:00:00.000Z'
        }
      ],
      goals: [{ id: 10, user_id: 1, title: 'Daily reading habit', status: 'Active' }],
      routines: [
        {
          id: 100,
          goal_id: 10,
          user_id: 1,
          name: 'Morning reading session',
          schedule_type: 'fixed',
          scheduled_days: JSON.stringify(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
          weekly_target: 7,
          preferred_time: '7:30 AM',
          expected_minutes: 20,
          minimum_effort: '5 min',
          status: 'Active'
        }
      ],
      occurrences: [
        {
          id: 500,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-08',
          scheduled_time: '7:30 AM',
          expected_minutes: 20,
          status: 'Completed'
        }
      ],
      circles: [
        {
          id: 50,
          creator_id: 1,
          name: 'Morning Focus Circle',
          objective: 'Consistency',
          purpose: 'Focus',
          invite_code: 'GS-1111-AAAA',
          status: 'Active'
        }
      ],
      memberships: [
        {
          id: 1,
          circle_id: 50,
          user_id: 1,
          role: 'CREATOR',
          status: 'Active',
          share_routine_status: 1,
          share_goal_title: 1,
          linked_routine_ids: JSON.stringify([100])
        },
        {
          id: 2,
          circle_id: 50,
          user_id: 2,
          role: 'MEMBER',
          status: 'Active',
          share_routine_status: 0,
          share_goal_title: 0,
          linked_routine_ids: JSON.stringify([])
        }
      ],
      partners: [{ user_id: 2, partner_user_id: 1, circle_id: 50 }]
    });
    app = createApp({ db, config, nowProvider: fixedNow });
  });

  async function loginAgent(email, password = 'Str0ng!Pass2026') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    assert.equal(res.status, 200);
    return agent;
  }

  it('requires authentication and updates profile info, preferences, notifications, and timezone cleanly', async () => {
    const unauth = await request(app).get('/api/profile');
    assert.equal(unauth.status, 401);

    const alex = await loginAgent('alex@example.com');
    const getRes = await alex.get('/api/profile');
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.profile.email, 'alex@example.com');
    assert.equal(getRes.body.sessions.length, 1);
    assert.equal(getRes.body.sessions[0].isCurrent, true);
    assert.equal(getRes.body.capabilities.emailDelivery, false);

    // Reject duplicate email belonging to Maya
    const dupRes = await alex.put('/api/profile/info').send({
      fullName: 'Alex Rivera',
      email: 'maya@example.com'
    });
    assert.equal(dupRes.status, 409);

    // Update profile info
    const infoRes = await alex.put('/api/profile/info').send({
      fullName: 'Alex J. Rivera',
      email: 'alex.updated@example.com'
    });
    assert.equal(infoRes.status, 200);
    assert.equal(infoRes.body.profile.fullName, 'Alex J. Rivera');
    assert.equal(infoRes.body.profile.email, 'alex.updated@example.com');

    // Update timezone to America/Los_Angeles (2026-12-09T03:00Z -> local date 2026-12-08!)
    const prefLa = await alex.put('/api/profile/preferences').send({
      timezone: 'America/Los_Angeles',
      dateFormat: 'DD/MM/YYYY',
      reminderPreference: '30 minutes before activity'
    });
    assert.equal(prefLa.status, 200);
    assert.equal(prefLa.body.profile.timezone, 'America/Los_Angeles');
    assert.equal(prefLa.body.profile.dateFormat, 'DD/MM/YYYY');

    const todayLa = await alex.get('/api/today');
    assert.equal(todayLa.status, 200);
    assert.equal(todayLa.body.date, '2026-12-08');
    assert.equal(todayLa.body.userTimezone, 'America/Los_Angeles');

    // Switching timezone to Asia/Kolkata rolls Today date cleanly to 2026-12-09 without corrupting 2026-12-08 record!
    await alex.put('/api/profile/preferences').send({
      timezone: 'Asia/Kolkata',
      dateFormat: 'YYYY-MM-DD',
      reminderPreference: '15 minutes before activity'
    });
    const todayIn = await alex.get('/api/today');
    assert.equal(todayIn.body.date, '2026-12-09');
    assert.equal(db.occurrences[0].scheduled_date, '2026-12-08'); // historical date untouched!

    // Notification preferences persistence
    const notifRes = await alex.put('/api/profile/notifications').send({
      notifyUpcoming: false,
      notifyMissed: true,
      notifyWeekly: false,
      notifyPartner: true,
      notifyCircles: true
    });
    assert.equal(notifRes.status, 200);
    assert.equal(notifRes.body.profile.notifyUpcoming, false);
    assert.equal(notifRes.body.profile.notifyCircles, true);
  });

  it('enforces profile privacy settings across accountability circles and 1-on-1 partners', async () => {
    const alex = await loginAgent('alex@example.com');
    const maya = await loginAgent('maya@example.com');

    // Initially Alex allows circles_and_partner + status_and_routine -> Maya sees Morning reading session
    const initialMaya = await maya.get('/api/circles');
    assert.equal(initialMaya.body.partner.recentCheckins[0].routineName, 'Morning reading session');

    // Alex changes privacyProgressLevel to 'status_only' -> routine names and goal titles are masked on backend
    const statusOnlyRes = await alex.put('/api/profile/privacy').send({
      privacyVisibility: 'circles_and_partner',
      privacyProgressLevel: 'status_only'
    });
    assert.equal(statusOnlyRes.status, 200);

    const mayaStatusOnly = await maya.get('/api/circles');
    assert.equal(
      mayaStatusOnly.body.partner.recentCheckins[0].routineName,
      'Shared activity (status only)'
    );
    assert.equal(mayaStatusOnly.body.partner.recentCheckins[0].goalTitle, null);

    // Alex sets profile visibility to 'private' -> ALL check-ins & partner commitments blocked despite circle link
    await alex.put('/api/profile/privacy').send({
      privacyVisibility: 'private',
      privacyProgressLevel: 'status_only'
    });
    const mayaPrivate = await maya.get('/api/circles');
    const alexInCircle = mayaPrivate.body.circles[0].members.find((m) => m.userId === 1);
    assert.deepEqual(alexInCircle.permittedCheckins, []);
    assert.equal(mayaPrivate.body.partner.sharingEnabled, false);
    assert.deepEqual(mayaPrivate.body.partner.recentCheckins, []);
  });

  it('validates password changes, revokes other sessions, and handles account deletion safely', async () => {
    const alexSession1 = await loginAgent('alex@example.com');
    const alexSession2 = await loginAgent('alex@example.com');

    // Wrong current password rejected
    const badPw = await alexSession1.post('/api/profile/password').send({
      currentPassword: 'WrongPassword1',
      newPassword: 'NewStr0ng!Pass2027',
      confirmNewPassword: 'NewStr0ng!Pass2027'
    });
    assert.equal(badPw.status, 401);

    // Valid password change updates hash and revokes session 2 while keeping session 1 active
    const okPw = await alexSession1.post('/api/profile/password').send({
      currentPassword: 'Str0ng!Pass2026',
      newPassword: 'NewStr0ng!Pass2027',
      confirmNewPassword: 'NewStr0ng!Pass2027'
    });
    assert.equal(okPw.status, 200);

    const s2Blocked = await alexSession2.get('/api/profile');
    assert.equal(s2Blocked.status, 401);

    // Export data works cleanly
    const exportRes = await alexSession1.get('/api/profile/export');
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.body.goals.length, 1);

    // Account deletion rejects wrong confirmation text or wrong password
    const badDel = await alexSession1.post('/api/profile/delete-account').send({
      currentPassword: 'NewStr0ng!Pass2027',
      confirmationText: 'NOPE'
    });
    assert.equal(badDel.status, 400);

    // Valid deletion cleans personal data, hands over circle creator role to Maya, revokes session, and blocks access
    const delRes = await alexSession1.post('/api/profile/delete-account').send({
      currentPassword: 'NewStr0ng!Pass2027',
      confirmationText: 'DELETE'
    });
    assert.equal(delRes.status, 200);

    const afterDelete = await alexSession1.get('/api/profile');
    assert.equal(afterDelete.status, 401);

    const loginAfterDel = await request(app).post('/api/auth/login').send({
      email: 'alex@example.com',
      password: 'NewStr0ng!Pass2027'
    });
    assert.equal(loginAfterDel.status, 401);

    // Verify Maya inherited circle creator cleanly and Alex's personal goals were removed
    assert.equal(db.memberships.find((m) => m.user_id === 2).role, 'CREATOR');
    assert.equal(db.goals.length, 0);
    assert.equal(db.users.find((u) => u.id === 1).status, 'Deleted');
  });
});
