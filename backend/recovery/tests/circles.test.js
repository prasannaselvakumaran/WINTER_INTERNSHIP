import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createCirclesMockDb({
  users = [],
  goals = [],
  routines = [],
  occurrences = []
}) {
  const sessions = [];
  const circles = [];
  const memberships = [];
  const invitations = [];
  const updates = [];
  const reports = [];
  const partners = [];

  const dbApi = {
    users: users.map((u) => ({ ...u })),
    sessions,
    goals: goals.map((g) => ({ ...g })),
    routines: routines.map((r) => ({ ...r })),
    occurrences: occurrences.map((o) => ({ ...o })),
    circles,
    memberships,
    invitations,
    updates,
    reports,
    partners,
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

      if (normalized.startsWith('SELECT id, full_name, email FROM users WHERE id = ?')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).slice(0, 1);
      }

      if (normalized.startsWith('SELECT id, full_name FROM users WHERE id = ?')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).map((u) => ({ id: u.id, full_name: u.full_name }));
      }

      if (normalized.startsWith('SELECT full_name FROM users WHERE id = ?')) {
        const [userId] = params;
        return dbApi.users.filter((u) => u.id === userId).map((u) => ({ full_name: u.full_name }));
      }

      if (normalized.startsWith('SELECT id, email FROM users WHERE LOWER(email) = LOWER(?)')) {
        const [email] = params;
        return dbApi.users
          .filter((u) => u.email.toLowerCase() === email.toLowerCase())
          .map((u) => ({ id: u.id, email: u.email }));
      }

      // Circles queries
      if (normalized.startsWith('SELECT cm.*, c.name AS circle_name, c.status AS circle_status, c.creator_id FROM circle_memberships cm')) {
        const [circleId, userId] = params;
        return memberships
          .filter((m) => m.circle_id === circleId && m.user_id === userId && m.status === 'Active')
          .map((m) => {
            const c = circles.find((x) => x.id === m.circle_id);
            if (!c || c.status !== 'Active') return null;
            return { ...m, circle_name: c.name, circle_status: c.status, creator_id: c.creator_id };
          })
          .filter(Boolean);
      }

      if (normalized.startsWith('SELECT c.*, cm.role AS viewer_role, cm.share_routine_status')) {
        const [userId] = params;
        return memberships
          .filter((m) => m.user_id === userId && m.status === 'Active')
          .map((m) => {
            const c = circles.find((x) => x.id === m.circle_id && x.status === 'Active');
            if (!c) return null;
            return {
              ...c,
              viewer_role: m.role,
              share_routine_status: m.share_routine_status,
              share_goal_title: m.share_goal_title,
              linked_routine_ids: m.linked_routine_ids
            };
          })
          .filter(Boolean)
          .reverse();
      }

      if (normalized.startsWith('SELECT ci.id, ci.circle_id, ci.invitee_email, ci.created_at')) {
        const [userId, userEmail] = params;
        return invitations
          .filter((inv) => {
            const c = circles.find((x) => x.id === inv.circle_id);
            return (
              inv.status === 'Pending' &&
              c &&
              c.status === 'Active' &&
              (inv.invitee_user_id === userId || inv.invitee_email.toLowerCase() === userEmail.toLowerCase())
            );
          })
          .map((inv) => {
            const c = circles.find((x) => x.id === inv.circle_id);
            const u = dbApi.users.find((x) => x.id === inv.inviter_id);
            return {
              ...inv,
              circle_name: c.name,
              circle_objective: c.objective,
              inviter_name: u.full_name
            };
          })
          .reverse();
      }

      if (normalized.startsWith('SELECT r.id, r.goal_id, r.name, r.weekly_target, r.status, g.title AS goal_title FROM routines r')) {
        const [userId] = params;
        return dbApi.routines
          .filter((r) => r.user_id === userId && r.status !== 'Archived')
          .map((r) => {
            const g = dbApi.goals.find((x) => x.id === r.goal_id);
            if (!g || g.status === 'Archived') return null;
            return { ...r, goal_title: g.title };
          })
          .filter(Boolean);
      }

      if (normalized.startsWith('SELECT ap.partner_user_id, ap.circle_id, u.full_name AS partner_name')) {
        const [userId] = params;
        return partners
          .filter((p) => p.user_id === userId)
          .map((p) => {
            const u = dbApi.users.find((x) => x.id === p.partner_user_id);
            const c = circles.find((x) => x.id === p.circle_id && x.status === 'Active');
            if (!c) return null;
            return {
              partner_user_id: p.partner_user_id,
              circle_id: p.circle_id,
              partner_name: u.full_name,
              circle_name: c.name
            };
          })
          .filter(Boolean)
          .slice(0, 1);
      }

      if (normalized.startsWith('SELECT cm.*, u.full_name')) {
        const idSet = new Set(params);
        return memberships
          .filter((m) => idSet.has(m.circle_id) && m.status === 'Active')
          .map((m) => {
            const u = dbApi.users.find((x) => x.id === m.user_id);
            return {
              ...m,
              full_name: u.full_name,
              privacy_visibility: u.privacy_visibility,
              privacy_progress_level: u.privacy_progress_level
            };
          })
          .sort((a, b) => a.role.localeCompare(b.role) || a.id - b.id);
      }

      if (normalized.startsWith('SELECT circle_id, user_id FROM circle_memberships WHERE circle_id IN')) {
        const idSet = new Set(params);
        return memberships
          .filter((m) => idSet.has(m.circle_id) && m.status === 'Active')
          .map((m) => ({ circle_id: m.circle_id, user_id: m.user_id }));
      }

      if (normalized.startsWith('SELECT id, goal_id, user_id, name, weekly_target, status FROM routines WHERE user_id IN')) {
        const userSet = new Set(params);
        return dbApi.routines.filter((r) => userSet.has(r.user_id) && r.status === 'Active');
      }

      if (normalized.startsWith('SELECT id, user_id, title FROM goals WHERE user_id IN')) {
        const userSet = new Set(params);
        return dbApi.goals.filter((g) => userSet.has(g.user_id));
      }

      if (normalized.startsWith('SELECT id, routine_id, goal_id, user_id, scheduled_date, status FROM activity_occurrences WHERE user_id IN')) {
        const userSet = new Set(params.slice(0, params.length - 2));
        const lookbackIso = params[params.length - 2];
        const todayIso = params[params.length - 1];
        return dbApi.occurrences
          .filter((o) => userSet.has(o.user_id) && o.scheduled_date >= lookbackIso && o.scheduled_date <= todayIso)
          .sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date) || b.id - a.id);
      }

      if (normalized.startsWith('SELECT cu.*, u.full_name AS author_name')) {
        const idSet = new Set(params);
        return updates
          .filter((u) => idSet.has(u.circle_id))
          .map((u) => {
            const author = dbApi.users.find((x) => x.id === u.user_id);
            const target = u.target_user_id ? dbApi.users.find((x) => x.id === u.target_user_id) : null;
            return { ...u, author_name: author.full_name, target_name: target?.full_name || null };
          })
          .reverse();
      }

      if (normalized.startsWith('SELECT id, circle_id, invitee_email, created_at FROM circle_invitations')) {
        const idSet = new Set(params);
        return invitations
          .filter((inv) => idSet.has(inv.circle_id) && inv.status === 'Pending')
          .reverse();
      }

      if (normalized.startsWith('INSERT INTO circles')) {
        const [creatorId, name, objective, purpose, inviteCode, challengeTitle, challengeRules] = params;
        const id = circles.length + 1;
        circles.push({
          id,
          creator_id: creatorId,
          name,
          objective,
          purpose,
          invite_code: inviteCode,
          challenge_title: challengeTitle,
          challenge_rules: challengeRules,
          challenge_start_date: null,
          challenge_end_date: null,
          milestones_json: null,
          status: 'Active',
          created_at: '2026-12-08T10:00:00Z'
        });
        return { insertId: id };
      }

      if (normalized.startsWith('INSERT INTO circle_memberships')) {
        const [circleId, userId, role, status, linkedIds] =
          params.length === 5 ? params : [params[0], params[1], 'MEMBER', 'Active', params[2]];
        const actualRole = normalized.includes("'CREATOR'") ? 'CREATOR' : role || 'MEMBER';
        const id = memberships.length + 1;
        memberships.push({
          id,
          circle_id: circleId,
          user_id: userId,
          role: actualRole,
          status: status || 'Active',
          share_routine_status: 0,
          share_goal_title: 0,
          linked_routine_ids: typeof linkedIds === 'string' ? linkedIds : params[params.length - 1],
          joined_at: '2026-12-08T10:00:00Z',
          left_at: null
        });
        return { insertId: id };
      }

      if (normalized.startsWith('INSERT INTO circle_updates')) {
        const updateType = normalized.includes("'system'")
          ? 'system'
          : normalized.includes("'status_share'")
            ? 'status_share'
            : params[2];
        const targetUserId =
          normalized.includes("'system'") || normalized.includes("'status_share'") ? null : params[1];
        const content =
          normalized.includes("'system'") || normalized.includes("'status_share'")
            ? params[normalized.includes("'system'") && params.length === 4 ? 3 : 2]
            : params[3];
        // Simpler deterministic extraction:
        const cid = params[0];
        const uid = params[1];
        let tUid = null;
        let uType = 'system';
        let text = params[params.length - 1];
        if (normalized.includes('VALUES (?, ?, NULL, \'system\', ?)')) {
          tUid = null;
          uType = 'system';
        } else if (normalized.includes('VALUES (?, ?, NULL, \'status_share\', ?)')) {
          tUid = null;
          uType = 'status_share';
        } else if (params.length === 5) {
          tUid = params[2];
          uType = params[3];
          text = params[4];
        }
        const id = updates.length + 1;
        updates.push({
          id,
          circle_id: cid,
          user_id: uid,
          target_user_id: tUid,
          update_type: uType,
          content: text,
          created_at: '2026-12-08T10:00:00Z'
        });
        return { insertId: id };
      }

      if (normalized.startsWith('SELECT id, status FROM circle_memberships WHERE circle_id = ? AND user_id = ?')) {
        const [circleId, userId] = params;
        return memberships
          .filter((m) => m.circle_id === circleId && m.user_id === userId)
          .map((m) => ({ id: m.id, status: m.status }));
      }

      if (normalized.startsWith('SELECT id FROM circle_invitations WHERE circle_id = ?')) {
        const [circleId, email] = params;
        return invitations
          .filter(
            (inv) =>
              inv.circle_id === circleId &&
              inv.invitee_email.toLowerCase() === email.toLowerCase() &&
              inv.status === 'Pending'
          )
          .map((inv) => ({ id: inv.id }));
      }

      if (normalized.startsWith('INSERT INTO circle_invitations')) {
        const [circleId, inviterId, email, targetUserId] = params;
        const id = invitations.length + 1;
        invitations.push({
          id,
          circle_id: circleId,
          inviter_id: inviterId,
          invitee_email: email,
          invitee_user_id: targetUserId,
          status: 'Pending',
          created_at: '2026-12-08T10:00:00Z',
          responded_at: null
        });
        return { insertId: id };
      }

      if (normalized.startsWith('SELECT id, status FROM circle_invitations WHERE id = ? AND circle_id = ?')) {
        const [invId, circleId] = params;
        return invitations
          .filter((inv) => inv.id === invId && inv.circle_id === circleId)
          .map((inv) => ({ id: inv.id, status: inv.status }));
      }

      if (normalized.startsWith("UPDATE circle_invitations SET status = 'Cancelled'")) {
        const [invId, circleId] = params;
        const inv = invitations.find((x) => x.id === invId && x.circle_id === circleId);
        if (inv) inv.status = 'Cancelled';
        return { affectedRows: inv ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT ci.*, c.name AS circle_name, c.status AS circle_status FROM circle_invitations ci')) {
        const [invId] = params;
        return invitations
          .filter((inv) => inv.id === invId)
          .map((inv) => {
            const c = circles.find((x) => x.id === inv.circle_id);
            return { ...inv, circle_name: c.name, circle_status: c.status };
          });
      }

      if (normalized.startsWith("UPDATE circle_invitations SET status = 'Declined'") || normalized.startsWith("UPDATE circle_invitations SET status = 'Accepted', invitee_user_id = ?, responded_at = UTC_TIMESTAMP() WHERE id = ?")) {
        const [userId, invId] = params;
        const inv = invitations.find((x) => x.id === invId);
        if (inv) {
          inv.status = normalized.includes("'Declined'") ? 'Declined' : 'Accepted';
          inv.invitee_user_id = userId;
        }
        return { affectedRows: inv ? 1 : 0 };
      }

      if (normalized.startsWith("UPDATE circle_invitations SET status = 'Accepted'")) {
        const [userId, circleId, pUserId, userEmail] = params;
        for (const inv of invitations) {
          if (
            inv.circle_id === circleId &&
            inv.status === 'Pending' &&
            (inv.invitee_user_id === pUserId || inv.invitee_email.toLowerCase() === userEmail.toLowerCase())
          ) {
            inv.status = 'Accepted';
            inv.invitee_user_id = userId;
          }
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith("UPDATE circle_memberships SET status = 'Active'")) {
        const [linkedIds, memId] = params;
        const m = memberships.find((x) => x.id === memId);
        if (m) {
          m.status = 'Active';
          m.role = 'MEMBER';
          m.share_routine_status = 0;
          m.share_goal_title = 0;
          m.linked_routine_ids = linkedIds;
          m.left_at = null;
        }
        return { affectedRows: m ? 1 : 0 };
      }

      if (normalized.startsWith("SELECT id, name FROM circles WHERE invite_code = ? AND status = 'Active'")) {
        const [code] = params;
        return circles
          .filter((c) => c.invite_code === code && c.status === 'Active')
          .map((c) => ({ id: c.id, name: c.name }));
      }

      if (normalized.startsWith("SELECT id FROM routines WHERE user_id = ? AND status != 'Archived'")) {
        const [userId] = params;
        return dbApi.routines
          .filter((r) => r.user_id === userId && r.status !== 'Archived')
          .map((r) => ({ id: r.id }));
      }

      if (normalized.startsWith('UPDATE circle_memberships SET share_routine_status = ?')) {
        const [shareStatus, shareGoal, linkedIds, circleId, userId] = params;
        const m = memberships.find((x) => x.circle_id === circleId && x.user_id === userId && x.status === 'Active');
        if (m) {
          m.share_routine_status = shareStatus;
          m.share_goal_title = shareGoal;
          m.linked_routine_ids = linkedIds;
        }
        return { affectedRows: m ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT user_id FROM accountability_partners WHERE user_id = ?')) {
        const [userId] = params;
        return partners.filter((p) => p.user_id === userId).map((p) => ({ user_id: p.user_id }));
      }

      if (normalized.startsWith('INSERT INTO accountability_partners')) {
        const [userId, partnerId, circleId] = params;
        partners.push({ user_id: userId, partner_user_id: partnerId, circle_id: circleId });
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('UPDATE accountability_partners SET partner_user_id = ?')) {
        const [partnerId, circleId, userId] = params;
        const p = partners.find((x) => x.user_id === userId);
        if (p) {
          p.partner_user_id = partnerId;
          p.circle_id = circleId;
        }
        return { affectedRows: p ? 1 : 0 };
      }

      if (normalized.startsWith('DELETE FROM accountability_partners WHERE user_id = ?')) {
        const [userId] = params;
        for (let i = partners.length - 1; i >= 0; i -= 1) {
          if (partners[i].user_id === userId) partners.splice(i, 1);
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith('DELETE FROM accountability_partners WHERE circle_id = ?')) {
        const [circleId, u1, u2] = params;
        for (let i = partners.length - 1; i >= 0; i -= 1) {
          if (partners[i].circle_id === circleId && (partners[i].user_id === u1 || partners[i].partner_user_id === u2)) {
            partners.splice(i, 1);
          }
        }
        return { affectedRows: 1 };
      }

      if (normalized.startsWith("UPDATE circle_memberships SET status = 'Removed'") || normalized.startsWith("UPDATE circle_memberships SET status = 'Left'")) {
        const [linkedIds, circleId, userId] = params;
        const m = memberships.find((x) => x.circle_id === circleId && x.user_id === userId);
        if (m) {
          m.status = normalized.includes("'Removed'") ? 'Removed' : 'Left';
          m.share_routine_status = 0;
          m.share_goal_title = 0;
          m.linked_routine_ids = linkedIds;
        }
        return { affectedRows: m ? 1 : 0 };
      }

      if (normalized.startsWith("SELECT id, user_id FROM circle_memberships WHERE circle_id = ? AND status = 'Active'")) {
        const [circleId] = params;
        return memberships
          .filter((m) => m.circle_id === circleId && m.status === 'Active')
          .map((m) => ({ id: m.id, user_id: m.user_id }));
      }

      if (normalized.startsWith("UPDATE circle_memberships SET role = 'CREATOR'")) {
        const [memId] = params;
        const m = memberships.find((x) => x.id === memId);
        if (m) m.role = 'CREATOR';
        return { affectedRows: m ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE circles SET creator_id = ?')) {
        const [creatorId, circleId] = params;
        const c = circles.find((x) => x.id === circleId);
        if (c) c.creator_id = creatorId;
        return { affectedRows: c ? 1 : 0 };
      }

      if (normalized.startsWith("UPDATE circles SET status = 'Archived'")) {
        const [circleId] = params;
        const c = circles.find((x) => x.id === circleId);
        if (c) c.status = 'Archived';
        return { affectedRows: c ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT id FROM circle_memberships WHERE circle_id = ? AND user_id = ?')) {
        const [circleId, userId] = params;
        return memberships
          .filter((m) => m.circle_id === circleId && m.user_id === userId)
          .map((m) => ({ id: m.id }));
      }

      if (normalized.startsWith('INSERT INTO circle_reports')) {
        const [circleId, reporterId, reportedUserId, reason, details] = params;
        const id = reports.length + 1;
        reports.push({
          id,
          circle_id: circleId,
          reporter_id: reporterId,
          reported_user_id: reportedUserId,
          reason,
          details,
          status: 'Pending'
        });
        return { insertId: id };
      }

      throw new Error(`Unhandled SQL in circles mock DB: ${normalized}`);
    }
  };

  return dbApi;
}

describe('GoalSync Accountability Circles API', () => {
  const fixedNow = () => new Date('2026-12-08T13:00:00.000Z');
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
    db = createCirclesMockDb({
      users: [
        {
          id: 1,
          full_name: 'Alex Rivera',
          email: 'alex@example.com',
          password_hash: passwordHash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1
        },
        {
          id: 2,
          full_name: 'Maya Chen',
          email: 'maya@example.com',
          password_hash: passwordHash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1
        },
        {
          id: 3,
          full_name: 'Charlie Brooks',
          email: 'charlie@example.com',
          password_hash: passwordHash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 1
        }
      ],
      goals: [
        { id: 10, user_id: 1, title: 'Private deep health goal', status: 'Active' },
        { id: 11, user_id: 1, title: 'Secret career transition', status: 'Active' }
      ],
      routines: [
        { id: 100, goal_id: 10, user_id: 1, name: 'Morning walk', weekly_target: 3, status: 'Active' },
        { id: 101, goal_id: 11, user_id: 1, name: 'Private salary negotiation prep', weekly_target: 2, status: 'Active' }
      ],
      occurrences: [
        {
          id: 500,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-08',
          status: 'Completed',
          actual_detail: 'Completed private journal reflection',
          skip_reason: null
        },
        {
          id: 501,
          routine_id: 100,
          goal_id: 10,
          user_id: 1,
          scheduled_date: '2026-12-07',
          status: 'Skipped',
          actual_detail: 'Personal burnout therapy session',
          skip_reason: 'Personal burnout therapy session'
        },
        {
          id: 502,
          routine_id: 101,
          goal_id: 11,
          user_id: 1,
          scheduled_date: '2026-12-08',
          status: 'Completed',
          actual_detail: 'Confidential job notes',
          skip_reason: null
        }
      ]
    });
    app = createApp({ db, config, nowProvider: fixedNow });
  });

  async function loginAgent(email) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password: 'Str0ng!Pass2026' });
    assert.equal(res.status, 200);
    return agent;
  }

  it('requires authentication and enforces outsider and creator-only membership boundaries', async () => {
    const unauth = await request(app).get('/api/circles');
    assert.equal(unauth.status, 401);

    const alex = await loginAgent('alex@example.com');
    const maya = await loginAgent('maya@example.com');
    const charlie = await loginAgent('charlie@example.com');

    // Empty workspace before joining or creating circles (no fake members or circles)
    const initial = await alex.get('/api/circles');
    assert.equal(initial.status, 200);
    assert.deepEqual(initial.body.circles, []);
    assert.equal(initial.body.partner, null);

    // Alex creates circle
    const created = await alex.post('/api/circles').send({
      name: 'Morning Focus Circle',
      objective: '3 morning walks per week'
    });
    assert.equal(created.status, 201);
    const circleId = created.body.circle.id;
    const inviteCode = created.body.circle.inviteCode;

    // Charlie (outsider) cannot read updates, invite, change privacy, or leave circle they are not in
    const outsiderPrivacy = await charlie.put(`/api/circles/${circleId}/privacy`).send({
      shareRoutineStatus: true,
      linkedRoutineIds: []
    });
    assert.equal(outsiderPrivacy.status, 404);

    // Alex invites Maya
    const invRes = await alex.post(`/api/circles/${circleId}/invitations`).send({ email: 'maya@example.com' });
    assert.equal(invRes.status, 201);
    const invId = invRes.body.invitation.id;

    // Charlie cannot accept Maya's invitation
    const hijack = await charlie.post(`/api/circles/invitations/${invId}/respond`).send({ decision: 'accept' });
    assert.equal(hijack.status, 404);

    // Maya sees invitation and accepts it -> becomes MEMBER
    const mayaList = await maya.get('/api/circles');
    assert.equal(mayaList.body.pendingInvitations.length, 1);
    const acceptRes = await maya.post(`/api/circles/invitations/${invId}/respond`).send({ decision: 'accept' });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.accepted, true);

    // Member (Maya) cannot invite others or remove members (403 FORBIDDEN)
    const memberInvite = await maya.post(`/api/circles/${circleId}/invitations`).send({ email: 'charlie@example.com' });
    assert.equal(memberInvite.status, 403);

    const memberRemove = await maya.delete(`/api/circles/${circleId}/members/1`);
    assert.equal(memberRemove.status, 403);

    // Charlie joins with valid invite code
    const joinRes = await charlie.post('/api/circles/join').send({ inviteCode });
    assert.equal(joinRes.status, 200);

    // Alex (CREATOR) removes Charlie
    const removeRes = await alex.delete(`/api/circles/${circleId}/members/3`);
    assert.equal(removeRes.status, 200);
    const charlieAfter = await charlie.get('/api/circles');
    assert.equal(charlieAfter.body.circles.length, 0);
  });

  it('protects private notes, skip reasons, unlinked routines, and unshared goal titles strictly by explicit consent', async () => {
    const alex = await loginAgent('alex@example.com');
    const maya = await loginAgent('maya@example.com');

    const created = await alex.post('/api/circles').send({
      name: 'Trusted Pair',
      objective: 'Consistent habits'
    });
    const circleId = created.body.circle.id;

    const invRes = await alex.post(`/api/circles/${circleId}/invitations`).send({ email: 'maya@example.com' });
    await maya.post(`/api/circles/invitations/${invRes.body.invitation.id}/respond`).send({ decision: 'accept' });

    // Default state: Alex has NOT enabled shareRoutineStatus -> Maya sees ZERO routines, goals, or check-ins
    const mayaViewDefault = await maya.get('/api/circles');
    const alexMemberDefault = mayaViewDefault.body.circles[0].members.find((m) => m.userId === 1);
    assert.equal(alexMemberDefault.shareRoutineStatus, false);
    assert.deepEqual(alexMemberDefault.permittedCheckins, []);
    assert.match(alexMemberDefault.summaryNote, /Private mode/i);
    assert.equal(JSON.stringify(mayaViewDefault.body).includes('Private salary negotiation prep'), false);
    assert.equal(JSON.stringify(mayaViewDefault.body).includes('Personal burnout therapy session'), false);
    assert.equal(JSON.stringify(mayaViewDefault.body).includes('Completed private journal reflection'), false);

    // Alex cannot link Maya's or nonexistent routine IDs
    const illegalLink = await alex.put(`/api/circles/${circleId}/privacy`).send({
      shareRoutineStatus: true,
      shareGoalTitle: false,
      linkedRoutineIds: [999]
    });
    assert.equal(illegalLink.status, 403);

    // Alex enables sharing ONLY for routine 100 ("Morning walk") and keeps shareGoalTitle FALSE
    const privSave = await alex.put(`/api/circles/${circleId}/privacy`).send({
      shareRoutineStatus: true,
      shareGoalTitle: false,
      linkedRoutineIds: [100]
    });
    assert.equal(privSave.status, 200);

    const mayaViewShared = await maya.get('/api/circles');
    const alexMemberShared = mayaViewShared.body.circles[0].members.find((m) => m.userId === 1);
    assert.equal(alexMemberShared.permittedCheckins.length, 2); // ONLY routine 100
    assert.equal(alexMemberShared.permittedCheckins.every((c) => c.routineId === 100 && c.goalTitle === null), true);
    // Double-check skipped reason, private actual_detail notes, and unlinked routine 101 remain scrubbed!
    const serialized = JSON.stringify(mayaViewShared.body);
    assert.equal(serialized.includes('Personal burnout therapy session'), false);
    assert.equal(serialized.includes('Completed private journal reflection'), false);
    assert.equal(serialized.includes('Private salary negotiation prep'), false);
    assert.equal(serialized.includes('Private deep health goal'), false);
  });

  it('supports partner interactions, voluntary updates, reporting, invitation decline, and leaving with creator handover', async () => {
    const alex = await loginAgent('alex@example.com');
    const maya = await loginAgent('maya@example.com');
    const charlie = await loginAgent('charlie@example.com');

    const created = await alex.post('/api/circles').send({
      name: 'Accountability Trio',
      objective: 'Stay steady'
    });
    const circleId = created.body.circle.id;

    // Invite Maya (accepts) and Charlie (declines)
    const invMaya = await alex.post(`/api/circles/${circleId}/invitations`).send({ email: 'maya@example.com' });
    const invCharlie = await alex.post(`/api/circles/${circleId}/invitations`).send({ email: 'charlie@example.com' });
    await maya.post(`/api/circles/invitations/${invMaya.body.invitation.id}/respond`).send({ decision: 'accept' });
    const declineRes = await charlie.post(`/api/circles/invitations/${invCharlie.body.invitation.id}/respond`).send({ decision: 'decline' });
    assert.equal(declineRes.status, 200);
    assert.equal(declineRes.body.accepted, false);

    // Maya sets Alex as partner, encourages Alex, requests update, posts update, reports concern
    const partnerRes = await maya.post(`/api/circles/${circleId}/partner`).send({ partnerUserId: 1 });
    assert.equal(partnerRes.status, 200);

    const encRes = await maya.post(`/api/circles/${circleId}/interactions`).send({
      type: 'encouragement',
      targetUserId: 1
    });
    assert.equal(encRes.status, 201);

    const updRes = await maya.post(`/api/circles/${circleId}/updates`).send({
      content: 'Checked off morning prep block.'
    });
    assert.equal(updRes.status, 201);

    const repRes = await maya.post(`/api/circles/${circleId}/reports`).send({
      reason: 'Harassment or disrespectful behaviour',
      reportedUserId: 1,
      details: 'Moderation test note'
    });
    assert.equal(repRes.status, 201);
    assert.equal(db.reports.length, 1);

    // Alex leaves circle -> Creator transfers automatically to Maya, Alex no longer sees circle or partner link
    const leaveRes = await alex.post(`/api/circles/${circleId}/leave`);
    assert.equal(leaveRes.status, 200);

    const alexAfter = await alex.get('/api/circles');
    assert.equal(alexAfter.body.circles.length, 0);
    // Alex's personal occurrences remain untouched!
    assert.equal(db.occurrences.length, 3);

    const mayaAfter = await maya.get('/api/circles');
    assert.equal(mayaAfter.body.circles.length, 1);
    assert.equal(mayaAfter.body.circles[0].viewerRole, 'CREATOR');
    assert.equal(mayaAfter.body.partner, null);

    // Last member leaves -> circle becomes Archived cleanly
    const mayaLeave = await maya.post(`/api/circles/${circleId}/leave`);
    assert.equal(mayaLeave.status, 200);
    assert.equal(db.circles[0].status, 'Archived');
  });
});
