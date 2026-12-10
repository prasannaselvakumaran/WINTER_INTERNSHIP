import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

/**
 * Full-system relational mock database covering all 6 migrations across
 * Auth, Onboarding, Today, Goals & Routines, Progress, Circles, Profile, and Admin.
 */
function createUnifiedGoalSyncDb(seedUsers = []) {
  const state = {
    users: seedUsers.map((u) => ({
      onboarding_completed: 0,
      last_recovery_ack_date: null,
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
      created_at: '2026-12-09T08:00:00Z',
      ...u
    })),
    sessions: [],
    goals: [],
    routines: [],
    occurrences: [],
    historyEvents: [],
    reflections: [],
    circles: [],
    memberships: [],
    invitations: [],
    updates: [],
    reports: [],
    partners: [],
    auditLogs: []
  };

  let nextId = 1000;
  const genId = () => {
    nextId += 1;
    return nextId;
  };

  const dbApi = {
    state,
    async healthCheck() {},
    async withTransaction(fn) {
      return fn({ query: dbApi.query });
    },
    async query(sql, params = []) {
      const normalized = sql.replace(/\$\d+/g, '?').replace(/\s+/g, ' ').trim();

      // --- AUTH & SESSIONS ---
      if (normalized.startsWith('SELECT id FROM users WHERE email = ?')) {
        return state.users.filter((u) => u.email === params[0]).map((u) => ({ id: u.id })).slice(0, 1);
      }
      if (normalized.startsWith('INSERT INTO users')) {
        const [fullName, email, passwordHash] = params;
        const id = genId();
        state.users.push({
          id,
          full_name: fullName,
          email,
          password_hash: passwordHash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 0,
          last_recovery_ack_date: null,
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
          created_at: '2026-12-09T09:00:00Z'
        });
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT id, full_name, email, password_hash')) {
        return state.users.filter((u) => u.email === params[0]).slice(0, 1);
      }
      if (normalized.startsWith('INSERT INTO user_sessions')) {
        const [userId, tokenJti, userAgent, ipAddress, expiresAt] = params;
        const id = genId();
        state.sessions.push({
          id,
          user_id: userId,
          token_jti: tokenJti,
          user_agent: userAgent,
          ip_address: ipAddress,
          revoked_at: null,
          expires_at: expiresAt,
          created_at: new Date().toISOString()
        });
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT u.id, u.full_name, u.email, u.role')) {
        const [jti, userId] = params;
        const sess = state.sessions.find((s) => s.token_jti === jti && s.user_id === userId && s.revoked_at === null);
        if (!sess) return [];
        const user = state.users.find((u) => u.id === sess.user_id);
        return user ? [user] : [];
      }
      if (normalized.startsWith('UPDATE user_sessions SET revoked_at =') && normalized.includes('WHERE token_jti = ?')) {
        const sess = state.sessions.find((s) => s.token_jti === params[0] && s.revoked_at === null);
        if (sess) sess.revoked_at = new Date().toISOString();
        return { affectedRows: sess ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE user_sessions SET revoked_at =') && normalized.includes('WHERE user_id = ? AND token_jti != ?')) {
        const [uid, jti] = params;
        let count = 0;
        for (const s of state.sessions) {
          if (s.user_id === uid && s.token_jti !== jti && s.revoked_at === null) {
            s.revoked_at = new Date().toISOString();
            count += 1;
          }
        }
        return { affectedRows: count };
      }
      if (normalized.startsWith('UPDATE user_sessions SET revoked_at =') && normalized.includes('WHERE user_id = ?')) {
        const [uid] = params;
        let count = 0;
        for (const s of state.sessions) {
          if (s.user_id === uid && s.revoked_at === null) {
            s.revoked_at = new Date().toISOString();
            count += 1;
          }
        }
        return { affectedRows: count };
      }

      // --- USERS PROFILE / ONBOARDING / GENERAL ---
      if (
        normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed, timezone, date_format, reminder_preference') ||
        normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed') ||
        normalized.startsWith('SELECT id, full_name, email, last_recovery_ack_date, timezone FROM users') ||
        normalized.startsWith('SELECT id, password_hash, status FROM users WHERE id = ?') ||
        normalized.startsWith('SELECT id, full_name, email FROM users WHERE id = ?') ||
        normalized.startsWith('SELECT id, full_name FROM users WHERE id = ?') ||
        normalized.startsWith('SELECT full_name FROM users WHERE id = ?')
      ) {
        return state.users.filter((u) => u.id === params[0]).slice(0, 1);
      }
      if (normalized.startsWith('SELECT id, email FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')) {
        const [email, uid] = params;
        return state.users.filter((u) => u.email.toLowerCase() === email.toLowerCase() && u.id !== uid).slice(0, 1);
      }
      if (normalized.startsWith('SELECT id, email FROM users WHERE LOWER(email) = LOWER(?)')) {
        return state.users.filter((u) => u.email.toLowerCase() === params[0].toLowerCase()).slice(0, 1);
      }
      if (normalized.startsWith('UPDATE users SET onboarding_completed = TRUE')) {
        const u = state.users.find((x) => x.id === params[0]);
        if (u) u.onboarding_completed = 1;
        return { affectedRows: u ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE users SET full_name = ?, email = ? WHERE id = ?')) {
        const u = state.users.find((x) => x.id === params[2]);
        if (u) {
          u.full_name = params[0];
          u.email = params[1];
        }
        return { affectedRows: u ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE users SET timezone = ?, date_format = ?, reminder_preference = ?')) {
        const u = state.users.find((x) => x.id === params[3]);
        if (u) {
          u.timezone = params[0];
          u.date_format = params[1];
          u.reminder_preference = params[2];
        }
        return { affectedRows: u ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE users SET privacy_visibility = ?, privacy_progress_level = ?')) {
        const u = state.users.find((x) => x.id === params[2]);
        if (u) {
          u.privacy_visibility = params[0];
          u.privacy_progress_level = params[1];
        }
        return { affectedRows: u ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE users SET password_hash = ? WHERE id = ?')) {
        const u = state.users.find((x) => x.id === params[1]);
        if (u) u.password_hash = params[0];
        return { affectedRows: u ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE users SET status = ? WHERE id = ?')) {
        const u = state.users.find((x) => x.id === params[1]);
        if (u) u.status = params[0];
        return { affectedRows: u ? 1 : 0 };
      }
      if (normalized.startsWith('SELECT id, token_jti, user_agent, ip_address, created_at, expires_at FROM user_sessions')) {
        return state.sessions.filter((s) => s.user_id === params[0] && s.revoked_at === null);
      }

      // --- GOALS & ROUTINES ---
      if (normalized.startsWith('INSERT INTO goals')) {
        const [userId, title, description, category, priority, targetDate] = params;
        const id = genId();
        state.goals.push({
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
        return state.goals.filter((g) => g.id === params[0] && g.user_id === params[1]).slice(0, 1);
      }
      if (normalized.startsWith('SELECT id, status FROM goals WHERE id = ? AND user_id = ?')) {
        return state.goals.filter((g) => g.id === params[0] && g.user_id === params[1]).slice(0, 1);
      }
      if (normalized.startsWith('SELECT * FROM goals WHERE user_id = ? AND status = ?')) {
        return state.goals.filter((g) => g.user_id === params[0] && g.status === params[1]).reverse();
      }
      if (normalized.startsWith('SELECT * FROM goals WHERE user_id = ?')) {
        return state.goals.filter((g) => g.user_id === params[0]).reverse();
      }
      if (normalized.startsWith('UPDATE goals SET title = ?')) {
        const [title, description, category, priority, targetDate, status, gid, uid] = params;
        const g = state.goals.find((x) => x.id === gid && x.user_id === uid);
        if (g) Object.assign(g, { title, description, category, priority, target_date: targetDate, status });
        return { affectedRows: g ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE goals SET outcome_summary = ?')) {
        const [summary, current, target, unit, gid, uid] = params;
        const g = state.goals.find((x) => x.id === gid && x.user_id === uid);
        if (g) Object.assign(g, { outcome_summary: summary, outcome_current: current, outcome_target: target, outcome_unit: unit });
        return { affectedRows: g ? 1 : 0 };
      }
      if (normalized.startsWith("UPDATE routines SET status = 'Archived' WHERE goal_id = ?")) {
        for (const r of state.routines) {
          if (r.goal_id === params[0] && r.user_id === params[1]) r.status = 'Archived';
        }
        return { affectedRows: 1 };
      }
      if (normalized.startsWith('INSERT INTO routines')) {
        const [goalId, userId, name, scheduleType, scheduledDays, weeklyTarget, preferredTime, expectedMinutes, minimumEffort, reminderSetting] = params;
        const id = genId();
        state.routines.push({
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
          allow_minimum: 1,
          reminder_setting: reminderSetting,
          status: 'Active'
        });
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT * FROM routines WHERE id = ? AND user_id = ?')) {
        return state.routines.filter((r) => r.id === params[0] && r.user_id === params[1]).slice(0, 1);
      }
      if (normalized.startsWith('SELECT * FROM routines WHERE user_id = ?')) {
        return state.routines.filter((r) => r.user_id === params[0]);
      }
      if (normalized.startsWith('SELECT r.*, g.title AS goal_title, g.status AS goal_status FROM routines r')) {
        return state.routines
          .filter((r) => r.user_id === params[0])
          .map((r) => {
            const g = state.goals.find((x) => x.id === r.goal_id);
            return { ...r, goal_title: g?.title || '', goal_status: g?.status || 'Active' };
          });
      }
      if (normalized.startsWith("SELECT id FROM routines WHERE user_id = ? AND status != 'Archived'")) {
        return state.routines.filter((r) => r.user_id === params[0] && r.status !== 'Archived').map((r) => ({ id: r.id }));
      }
      if (normalized.startsWith('UPDATE routines SET goal_id = ?')) {
        const [goalId, name, scheduleType, scheduledDays, weeklyTarget, preferredTime, expectedMinutes, minimumEffort, reminderSetting, status, rid, uid] = params;
        const r = state.routines.find((x) => x.id === rid && x.user_id === uid);
        if (r) {
          Object.assign(r, {
            goal_id: goalId,
            name,
            schedule_type: scheduleType,
            scheduled_days: scheduledDays,
            weekly_target: weeklyTarget,
            preferred_time: preferredTime,
            expected_minutes: expectedMinutes,
            minimum_effort: minimumEffort,
            reminder_setting: reminderSetting,
            status
          });
        }
        return { affectedRows: r ? 1 : 0 };
      }

      // --- ACTIVITY OCCURRENCES & HISTORY ---
      if (normalized.startsWith("DELETE FROM activity_occurrences WHERE goal_id = ? AND user_id = ? AND scheduled_date >= ?")) {
        const [gid, uid, dateIso] = params;
        for (let i = state.occurrences.length - 1; i >= 0; i -= 1) {
          const o = state.occurrences[i];
          if (o.goal_id === gid && o.user_id === uid && o.scheduled_date >= dateIso && (o.status === 'Pending' || o.status === 'Upcoming')) {
            state.occurrences.splice(i, 1);
          }
        }
        return { affectedRows: 1 };
      }
      if (normalized.startsWith("DELETE FROM activity_occurrences WHERE routine_id = ? AND user_id = ? AND scheduled_date >= ?")) {
        const [rid, uid, dateIso] = params;
        for (let i = state.occurrences.length - 1; i >= 0; i -= 1) {
          const o = state.occurrences[i];
          if (o.routine_id === rid && o.user_id === uid && o.scheduled_date >= dateIso && (o.status === 'Pending' || o.status === 'Upcoming')) {
            state.occurrences.splice(i, 1);
          }
        }
        return { affectedRows: 1 };
      }
      if (normalized.startsWith("SELECT id, status FROM activity_occurrences WHERE routine_id = ? AND user_id = ? AND scheduled_date = ?")) {
        return state.occurrences.filter((o) => o.routine_id === params[0] && o.user_id === params[1] && o.scheduled_date === params[2]);
      }
      if (normalized.startsWith("SELECT id, routine_id, goal_id, status, scheduled_date FROM activity_occurrences WHERE user_id = ? AND scheduled_date < ?")) {
        return state.occurrences.filter((o) => o.user_id === params[0] && o.scheduled_date < params[1] && (o.status === 'Pending' || o.status === 'Upcoming'));
      }
      if (normalized.startsWith("UPDATE activity_occurrences SET status = 'Missed'")) {
        const o = state.occurrences.find((x) => x.id === params[0] && x.user_id === params[1]);
        if (o) o.status = 'Missed';
        return { affectedRows: o ? 1 : 0 };
      }
      if (normalized.startsWith('SELECT routine_id FROM activity_occurrences WHERE user_id = ? AND scheduled_date = ?')) {
        return state.occurrences.filter((o) => o.user_id === params[0] && o.scheduled_date === params[1]).map((o) => ({ routine_id: o.routine_id }));
      }
      if (normalized.startsWith('SELECT routine_id, status FROM activity_occurrences WHERE user_id = ? AND scheduled_date BETWEEN ? AND ?')) {
        return state.occurrences.filter((o) => o.user_id === params[0] && o.scheduled_date >= params[1] && o.scheduled_date <= params[2]);
      }
      if (normalized.startsWith('INSERT INTO activity_occurrences')) {
        const id = genId();
        if (normalized.includes('parent_occurrence_id')) {
          const [routineId, goalId, userId, scheduledDate, scheduledTime, expectedMinutes, status, actualDetail, rescheduleCount, parentOccId] = params;
          state.occurrences.push({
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
        } else {
          const [routineId, goalId, userId, scheduledDate, scheduledTime, expectedMinutes, status] = params;
          state.occurrences.push({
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
            reschedule_count: 0,
            parent_occurrence_id: null
          });
        }
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT ao.*, r.name AS routine_name, r.minimum_effort, r.allow_minimum, g.title AS goal_title FROM activity_occurrences ao')) {
        const attach = (o) => {
          const r = state.routines.find((x) => x.id === o.routine_id);
          const g = state.goals.find((x) => x.id === o.goal_id);
          return { ...o, routine_name: r?.name, minimum_effort: r?.minimum_effort, allow_minimum: r?.allow_minimum ?? 1, goal_title: g?.title };
        };
        if (normalized.includes('WHERE ao.id = ? AND ao.user_id = ?')) {
          return state.occurrences.filter((o) => o.id === params[0] && o.user_id === params[1]).map(attach);
        }
        if (normalized.includes('WHERE ao.id = ? LIMIT 1')) {
          return state.occurrences.filter((o) => o.id === params[0]).map(attach);
        }
        return state.occurrences.filter((o) => o.user_id === params[0] && o.scheduled_date === params[1]).map(attach);
      }
      if (normalized.startsWith('SELECT id, routine_id, goal_id, scheduled_date, status, reschedule_count FROM activity_occurrences')) {
        return state.occurrences.filter((o) => o.user_id === params[0] && o.scheduled_date >= params[1]);
      }
      if (normalized.startsWith("UPDATE activity_occurrences SET status = 'Rescheduled'")) {
        const [resDate, resTime, nextCount, detail, occId, userId] = params;
        const o = state.occurrences.find((x) => x.id === occId && x.user_id === userId);
        if (o) Object.assign(o, { status: 'Rescheduled', rescheduled_to_date: resDate, rescheduled_to_time: resTime, reschedule_count: nextCount, actual_detail: detail });
        return { affectedRows: o ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE activity_occurrences SET status = ?')) {
        const [status, actualMinutes, actualDetail, skipReason, occId, userId] = params;
        const o = state.occurrences.find((x) => x.id === occId && x.user_id === userId);
        if (o) Object.assign(o, { status, actual_minutes: actualMinutes, actual_detail: actualDetail, skip_reason: skipReason });
        return { affectedRows: o ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE activity_occurrences SET goal_id = ?')) {
        const [goalId, time, mins, status, occId, userId] = params;
        const o = state.occurrences.find((x) => x.id === occId && x.user_id === userId);
        if (o) Object.assign(o, { goal_id: goalId, scheduled_time: time, expected_minutes: mins, status });
        return { affectedRows: o ? 1 : 0 };
      }
      if (normalized.startsWith('INSERT INTO activity_history_events')) {
        const id = genId();
        state.historyEvents.push({ id, sql_params: params, created_at: '2026-12-09' });
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT ao.id, ao.goal_id, ao.routine_id, ao.scheduled_date, ao.status')) {
        return state.occurrences
          .filter((o) => o.user_id === params[0])
          .map((o) => ({ ...o, routine_name: state.routines.find((r) => r.id === o.routine_id)?.name || 'Routine' }))
          .reverse();
      }
      if (normalized.startsWith('SELECT ahe.id, ahe.goal_id, ahe.routine_id')) {
        return [];
      }

      // --- PROGRESS & REFLECTIONS ---
      if (normalized.startsWith('SELECT ao.id, ao.routine_id, ao.goal_id, ao.scheduled_date, ao.scheduled_time')) {
        return state.occurrences.filter((o) => o.user_id === params[0] && o.scheduled_date <= params[1]);
      }
      if (normalized.startsWith('SELECT * FROM weekly_reflections WHERE user_id = ? AND week_start_date = ?')) {
        return state.reflections.filter((r) => r.user_id === params[0] && r.week_start_date === params[1]).slice(0, 1);
      }

      // --- CIRCLES ---
      if (normalized.startsWith('INSERT INTO circles')) {
        const [creatorId, name, objective, purpose, inviteCode, challengeTitle, challengeRules] = params;
        const id = genId();
        state.circles.push({
          id,
          creator_id: creatorId,
          name,
          objective,
          purpose,
          invite_code: inviteCode,
          challenge_title: challengeTitle,
          challenge_rules: challengeRules,
          status: 'Active',
          created_at: '2026-12-09T09:00:00Z'
        });
        return { insertId: id };
      }
      if (normalized.startsWith('INSERT INTO circle_memberships')) {
        const id = genId();
        const role = normalized.includes("'CREATOR'") ? 'CREATOR' : 'MEMBER';
        const [circleId, userId, linkedJson] = params;
        state.memberships.push({
          id,
          circle_id: circleId,
          user_id: userId,
          role,
          status: 'Active',
          share_routine_status: 0,
          share_goal_title: 0,
          linked_routine_ids: linkedJson,
          joined_at: new Date().toISOString()
        });
        return { insertId: id };
      }
      if (normalized.startsWith('INSERT INTO circle_updates')) {
        const id = genId();
        const typeMatch = normalized.match(/'([^']+)'/);
        const [circleId, userId, targetUserId, content] = params.length === 4 ? params : [params[0], params[1], params[2], params[4]];
        state.updates.push({
          id,
          circle_id: circleId,
          user_id: userId,
          target_user_id: targetUserId ?? null,
          update_type: params.length === 5 ? params[3] : (typeMatch ? typeMatch[1] : 'system'),
          content,
          created_at: '2026-12-09T09:30:00Z'
        });
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT cm.*, c.name AS circle_name, c.status AS circle_status, c.creator_id FROM circle_memberships cm')) {
        return state.memberships
          .filter((m) => m.circle_id === params[0] && m.user_id === params[1] && m.status === 'Active')
          .map((m) => {
            const c = state.circles.find((x) => x.id === m.circle_id);
            if (!c || c.status !== 'Active') return null;
            return { ...m, circle_name: c.name, circle_status: c.status, creator_id: c.creator_id };
          })
          .filter(Boolean);
      }
      if (normalized.startsWith('SELECT c.*, cm.role AS viewer_role, cm.share_routine_status')) {
        return state.memberships
          .filter((m) => m.user_id === params[0] && m.status === 'Active')
          .map((m) => {
            const c = state.circles.find((x) => x.id === m.circle_id);
            if (!c || c.status !== 'Active') return null;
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
      if (normalized.startsWith('SELECT ci.id, ci.circle_id, ci.invitee_email, ci.created_at, c.name AS circle_name')) {
        const [uid, email] = params;
        return state.invitations
          .filter((i) => i.status === 'Pending' && (i.invitee_user_id === uid || i.invitee_email.toLowerCase() === email.toLowerCase()))
          .map((i) => {
            const c = state.circles.find((x) => x.id === i.circle_id && x.status === 'Active');
            if (!c) return null;
            const inviter = state.users.find((u) => u.id === i.inviter_id);
            return { ...i, circle_name: c.name, circle_objective: c.objective, inviter_name: inviter?.full_name };
          })
          .filter(Boolean);
      }
      if (normalized.startsWith('SELECT r.id, r.goal_id, r.name, r.weekly_target, r.status, g.title AS goal_title FROM routines r')) {
        return state.routines
          .filter((r) => r.user_id === params[0] && r.status !== 'Archived')
          .map((r) => {
            const g = state.goals.find((x) => x.id === r.goal_id && x.status !== 'Archived');
            return g ? { ...r, goal_title: g.title } : null;
          })
          .filter(Boolean);
      }
      if (normalized.startsWith('SELECT ap.partner_user_id, ap.circle_id')) {
        return state.partners
          .filter((p) => p.user_id === params[0])
          .map((p) => {
            const u = state.users.find((x) => x.id === p.partner_user_id);
            const c = state.circles.find((x) => x.id === p.circle_id && x.status === 'Active');
            return c ? { ...p, partner_name: u?.full_name, circle_name: c.name } : null;
          })
          .filter(Boolean);
      }
      if (normalized.startsWith('SELECT cm.*, u.full_name, u.privacy_visibility, u.privacy_progress_level FROM circle_memberships cm')) {
        const idSet = new Set(params);
        return state.memberships
          .filter((m) => idSet.has(m.circle_id) && m.status === 'Active')
          .map((m) => {
            const u = state.users.find((x) => x.id === m.user_id);
            return {
              ...m,
              full_name: u?.full_name,
              privacy_visibility: u?.privacy_visibility ?? 'circles_and_partner',
              privacy_progress_level: u?.privacy_progress_level ?? 'status_only'
            };
          });
      }
      if (normalized.startsWith('SELECT circle_id, user_id FROM circle_memberships WHERE circle_id IN')) {
        const idSet = new Set(params);
        return state.memberships.filter((m) => idSet.has(m.circle_id) && m.status === 'Active');
      }
      if (normalized.startsWith("SELECT id, goal_id, user_id, name, weekly_target, status FROM routines WHERE user_id IN")) {
        const idSet = new Set(params);
        return state.routines.filter((r) => idSet.has(r.user_id) && r.status === 'Active');
      }
      if (normalized.startsWith("SELECT id, user_id, title FROM goals WHERE user_id IN")) {
        const idSet = new Set(params);
        return state.goals.filter((g) => idSet.has(g.user_id));
      }
      if (normalized.startsWith('SELECT id, routine_id, goal_id, user_id, scheduled_date, status FROM activity_occurrences WHERE user_id IN')) {
        const [lookbackIso, todayIso] = params.slice(-2);
        const idSet = new Set(params.slice(0, -2));
        return state.occurrences
          .filter((o) => idSet.has(o.user_id) && o.scheduled_date >= lookbackIso && o.scheduled_date <= todayIso)
          .sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date) || b.id - a.id);
      }
      if (normalized.startsWith('SELECT cu.*, u.full_name AS author_name')) {
        const idSet = new Set(params);
        return state.updates
          .filter((u) => idSet.has(u.circle_id))
          .map((u) => ({
            ...u,
            author_name: state.users.find((x) => x.id === u.user_id)?.full_name || 'Member',
            target_name: state.users.find((x) => x.id === u.target_user_id)?.full_name || null
          }))
          .reverse();
      }
      if (normalized.startsWith("SELECT id, circle_id, invitee_email, created_at FROM circle_invitations")) {
        const idSet = new Set(params);
        return state.invitations.filter((i) => idSet.has(i.circle_id) && i.status === 'Pending');
      }
      if (normalized.startsWith('SELECT id, status FROM circle_memberships WHERE circle_id = ? AND user_id = ?')) {
        return state.memberships.filter((m) => m.circle_id === params[0] && m.user_id === params[1]).slice(0, 1);
      }
      if (normalized.startsWith('SELECT id FROM circle_invitations WHERE circle_id = ? AND LOWER(invitee_email)')) {
        return state.invitations.filter((i) => i.circle_id === params[0] && i.invitee_email.toLowerCase() === params[1].toLowerCase() && i.status === 'Pending');
      }
      if (normalized.startsWith('INSERT INTO circle_invitations')) {
        const id = genId();
        const [circleId, inviterId, inviteeEmail, inviteeUserId] = params;
        state.invitations.push({ id, circle_id: circleId, inviter_id: inviterId, invitee_email: inviteeEmail, invitee_user_id: inviteeUserId, status: 'Pending', created_at: '2026-12-09' });
        return { insertId: id };
      }
      if (normalized.startsWith('SELECT ci.*, c.name AS circle_name, c.status AS circle_status FROM circle_invitations ci')) {
        const inv = state.invitations.find((i) => i.id === params[0]);
        if (!inv) return [];
        const c = state.circles.find((x) => x.id === inv.circle_id);
        return [{ ...inv, circle_name: c?.name, circle_status: c?.status }];
      }
      if (normalized.startsWith('UPDATE circle_invitations SET status =')) {
        const [status, uid, invId] = params;
        const inv = state.invitations.find((i) => i.id === invId);
        if (inv) Object.assign(inv, { status, invitee_user_id: uid });
        return { affectedRows: inv ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE circle_memberships SET share_routine_status = ?, share_goal_title = ?, linked_routine_ids = ?')) {
        const [shareR, shareG, linkedJson, cid, uid] = params;
        const m = state.memberships.find((x) => x.circle_id === cid && x.user_id === uid && x.status === 'Active');
        if (m) Object.assign(m, { share_routine_status: shareR, share_goal_title: shareG, linked_routine_ids: linkedJson });
        return { affectedRows: m ? 1 : 0 };
      }
      if (normalized.startsWith('SELECT user_id FROM accountability_partners WHERE user_id = ?')) {
        return state.partners.filter((p) => p.user_id === params[0]);
      }
      if (normalized.startsWith('INSERT INTO accountability_partners')) {
        state.partners.push({ user_id: params[0], partner_user_id: params[1], circle_id: params[2] });
        return { insertId: 1 };
      }
      if (normalized.startsWith('SELECT id FROM circle_memberships WHERE circle_id = ? AND user_id = ? LIMIT 1')) {
        return state.memberships.filter((m) => m.circle_id === params[0] && m.user_id === params[1]).slice(0, 1);
      }
      if (normalized.startsWith('INSERT INTO circle_reports')) {
        const id = genId();
        const [circleId, reporterId, reportedUserId, reason, details] = params;
        state.reports.push({ id, circle_id: circleId, reporter_id: reporterId, reported_user_id: reportedUserId, reason, details, status: 'Pending', created_at: '2026-12-09T09:45:00Z' });
        return { insertId: id };
      }

      // --- ADMIN ---
      if (normalized === 'SELECT id, role, status, created_at FROM users') {
        return state.users;
      }
      if (normalized.startsWith('SELECT DISTINCT user_id FROM activity_occurrences')) {
        const seen = new Set();
        return state.occurrences.filter((o) => o.scheduled_date >= params[0] && o.scheduled_date <= params[1] && !seen.has(o.user_id) && seen.add(o.user_id)).map((o) => ({ user_id: o.user_id }));
      }
      if (normalized.startsWith('SELECT id, name, objective, challenge_title, challenge_rules, challenge_start_date, challenge_end_date, status FROM circles')) {
        return [...state.circles].reverse();
      }
      if (normalized.startsWith('SELECT cr.*, c.name AS circle_name, ru.full_name AS reporter_name')) {
        return [...state.reports].reverse().map((r) => ({
          ...r,
          circle_name: state.circles.find((c) => c.id === r.circle_id)?.name,
          reporter_name: state.users.find((u) => u.id === r.reporter_id)?.full_name,
          reported_user_name: state.users.find((u) => u.id === r.reported_user_id)?.full_name || null,
          reviewed_by_name: state.users.find((u) => u.id === r.reviewed_by)?.full_name || null
        }));
      }
      if (normalized.startsWith('SELECT al.*, u.full_name AS admin_name FROM admin_audit_logs al')) {
        return [...state.auditLogs].reverse().map((a) => ({
          ...a,
          admin_name: state.users.find((u) => u.id === a.admin_user_id)?.full_name
        }));
      }
      if (normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed, created_at FROM users')) {
        return [...state.users].reverse();
      }
      if (normalized.startsWith("SELECT user_id, circle_id FROM circle_memberships WHERE status = 'Active'")) {
        return state.memberships.filter((m) => m.status === 'Active');
      }
      if (normalized.startsWith('SELECT user_id, scheduled_date FROM activity_occurrences')) {
        return state.occurrences;
      }
      if (normalized.startsWith('SELECT id, full_name, email, role, status, onboarding_completed, timezone, date_format, created_at FROM users WHERE id = ?')) {
        return state.users.filter((u) => u.id === params[0]).slice(0, 1);
      }
      if (normalized.startsWith('SELECT id, status FROM goals WHERE user_id = ?')) {
        return state.goals.filter((g) => g.user_id === params[0]);
      }
      if (normalized.startsWith('SELECT id FROM routines WHERE user_id = ?')) {
        return state.routines.filter((r) => r.user_id === params[0]);
      }
      if (normalized.startsWith('SELECT cm.circle_id, cm.role, cm.status, c.name AS circle_name, c.status AS circle_status FROM circle_memberships cm')) {
        return state.memberships
          .filter((m) => m.user_id === params[0] && m.status === 'Active')
          .map((m) => {
            const c = state.circles.find((x) => x.id === m.circle_id);
            return { ...m, circle_name: c?.name, circle_status: c?.status };
          });
      }
      if (normalized.startsWith('SELECT id FROM user_sessions WHERE user_id = ?')) {
        return state.sessions.filter((s) => s.user_id === params[0] && s.revoked_at === null);
      }
      if (normalized.startsWith('SELECT id FROM circle_reports WHERE reported_user_id = ?')) {
        return state.reports.filter((r) => r.reported_user_id === params[0]);
      }
      if (normalized.startsWith('SELECT scheduled_date FROM activity_occurrences WHERE user_id = ?')) {
        return state.occurrences.filter((o) => o.user_id === params[0]).slice(-1);
      }
      if (normalized.startsWith('SELECT id, full_name, email, role, status FROM users WHERE id = ? LIMIT 1 FOR UPDATE')) {
        return state.users.filter((u) => u.id === params[0]).slice(0, 1);
      }
      if (normalized.startsWith('SELECT cr.*, c.name AS circle_name FROM circle_reports cr')) {
        const r = state.reports.find((x) => x.id === params[0]);
        return r ? [{ ...r, circle_name: state.circles.find((c) => c.id === r.circle_id)?.name }] : [];
      }
      if (normalized.startsWith('UPDATE circle_reports SET status = ?, moderation_note = ?, reviewed_by = ?')) {
        const r = state.reports.find((x) => x.id === params[3]);
        if (r) Object.assign(r, { status: params[0], moderation_note: params[1], reviewed_by: params[2], reviewed_at: new Date().toISOString() });
        return { affectedRows: r ? 1 : 0 };
      }
      if (normalized.startsWith("UPDATE circles SET status = 'Restricted' WHERE id = ? AND status = 'Active'")) {
        const c = state.circles.find((x) => x.id === params[0] && x.status === 'Active');
        if (c) c.status = 'Restricted';
        return { affectedRows: c ? 1 : 0 };
      }
      if (normalized.startsWith('INSERT INTO admin_audit_logs')) {
        const id = genId();
        const typeMatch = normalized.match(/VALUES \(\?, \?, \?, '([^']+)', \?, \?, \?\)/);
        const [adminUserId, adminRole, action, targetId, targetSummary, reason] = params;
        state.auditLogs.push({
          id,
          admin_user_id: adminUserId,
          admin_role: adminRole,
          action,
          target_type: typeMatch ? typeMatch[1] : 'user',
          target_id: targetId,
          target_summary: targetSummary,
          reason,
          created_at: new Date().toISOString()
        });
        return { insertId: id };
      }

      throw new Error(`Unhandled SQL in unified E2E mock: ${normalized}`);
    }
  };
  return dbApi;
}

describe('GoalSync End-to-End Integration Journeys (A through G)', () => {
  let db;
  let app;

  beforeEach(async () => {
    const hash = await bcrypt.hash('Secret123!', 4);
    // 2026-12-09 is a Wednesday ("Wed")
    db = createUnifiedGoalSyncDb([
      {
        id: 1,
        full_name: 'Maya Peer',
        email: 'maya@goalsync.test',
        password_hash: hash,
        role: 'USER',
        status: 'Active',
        onboarding_completed: 1
      },
      {
        id: 2,
        full_name: 'Nadia Admin',
        email: 'admin@goalsync.test',
        password_hash: hash,
        role: 'SUPER_ADMIN',
        status: 'Active',
        onboarding_completed: 1
      }
    ]);

    const config = loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: 'e2e_unified_test_secret_key_min_32_characters',
      BCRYPT_ROUNDS: '4'
    });
    app = createApp({ db, config, nowProvider: () => new Date('2026-12-09T10:00:00Z') });
  });

  it('executes complete Journeys A through G end-to-end with data consistency, privacy, history preservation, and RBAC', async () => {
    const userAgent = request.agent(app);

    // === JOURNEY A: Register -> Sign in -> Onboarding -> Today ===
    const regRes = await request(app).post('/api/auth/register').send({
      fullName: 'Alex Rivera',
      email: 'alex@goalsync.test',
      password: 'Password123!',
      confirmPassword: 'Password123!'
    });
    assert.equal(regRes.status, 201);
    const alexId = regRes.body.user.id;

    const loginRes = await userAgent.post('/api/auth/login').send({
      email: 'alex@goalsync.test',
      password: 'Password123!'
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.onboardingCompleted, false);

    const onboardRes = await userAgent.post('/api/onboarding/complete').send({
      goal: {
        title: 'Read 12 books',
        description: 'Private motivation note for reading',
        category: 'Personal Development',
        priority: 'High',
        targetDate: '2026-12-31'
      },
      routine: {
        name: 'Morning Reading',
        scheduleType: 'fixed',
        scheduledDays: ['Mon', 'Wed', 'Fri'],
        weeklyTarget: 3,
        preferredTime: '7:30 AM',
        expectedMinutes: 30,
        minimumEffort: '5 minutes or 2 pages',
        reminderSetting: '15 min before'
      }
    });
    assert.equal(onboardRes.status, 201);
    assert.equal(onboardRes.body.user.onboardingCompleted, true);
    const goalId = onboardRes.body.goal.id;
    const routineId = onboardRes.body.routine.id;

    // === JOURNEY B: Today -> Complete Check-in -> Verify Today & Progress ===
    const today1 = await userAgent.get('/api/today');
    assert.equal(today1.status, 200);
    assert.equal(today1.body.commitments.length, 1);
    assert.equal(today1.body.commitments[0].status, 'Pending');

    const checkin1 = await userAgent
      .post(`/api/commitments/${today1.body.commitments[0].id}/checkin`)
      .send({ action: 'complete' });
    assert.equal(checkin1.status, 200);
    assert.equal(checkin1.body.occurrence.status, 'Completed');

    const todayAfter = await userAgent.get('/api/today');
    assert.equal(todayAfter.body.summary.completed, 1);
    assert.equal(todayAfter.body.streaks.current, 1);

    const progress1 = await userAgent.get('/api/progress?range=7');
    assert.equal(progress1.status, 200);
    assert.equal(progress1.body.summary.completed, 1);
    assert.equal(progress1.body.summary.adherencePct, 100);
    assert.equal(progress1.body.streaks.current, 1);

    // === JOURNEY C & D: Manage Goals/Routines & Verify History + Non-qualifying Minimum Rules ===
    const r2Res = await userAgent.post('/api/routines').send({
      goalId,
      name: 'Strict Sprint Writing',
      scheduleType: 'flexible',
      scheduledDays: [],
      weeklyTarget: 2,
      preferredTime: '8:30 AM',
      expectedMinutes: 45,
      minimumEffort: 'none',
      reminderSetting: '15 min before'
    });
    assert.equal(r2Res.status, 201);
    const routine2Id = r2Res.body.routine.id;

    // Edit Goal outcome separately from adherence
    const goalPatch = await userAgent.patch(`/api/goals/${goalId}`).send({
      outcomeSummary: '2 books finished',
      outcomeCurrent: 2,
      outcomeTarget: 12,
      outcomeUnit: 'books'
    });
    assert.equal(goalPatch.status, 200);

    // Seed an earlier Day (Mon Dec 7) skipped with private skip reason & a disallowed Minimum attempt
    db.state.occurrences.push({
      id: 901,
      routine_id: routineId,
      goal_id: goalId,
      user_id: alexId,
      scheduled_date: '2026-12-07',
      scheduled_time: '7:30 AM',
      expected_minutes: 30,
      status: 'Skipped',
      actual_minutes: null,
      actual_detail: 'Private medical appointment',
      skip_reason: 'Private doctor visit',
      rescheduled_to_date: null,
      rescheduled_to_time: null,
      reschedule_count: 0,
      parent_occurrence_id: null
    });

    // Attempting Minimum check-in on routine2 ('none') fails
    const todayWithR2 = await userAgent.get('/api/today');
    const r2Occ = todayWithR2.body.commitments.find((c) => c.routineId === routine2Id);
    assert.equal(r2Occ.minimumAllowed, false);
    const badMin = await userAgent.post(`/api/commitments/${r2Occ.id}/checkin`).send({ action: 'minimum' });
    assert.equal(badMin.status, 400);

    // Pause routine 2: removes Today's pending r2Occ without deleting Dec 7 or Dec 9 completed records
    const pauseRes = await userAgent.patch(`/api/routines/${routine2Id}`).send({ status: 'Paused' });
    assert.equal(pauseRes.status, 200);

    const progressAfterMgmt = await userAgent.get('/api/progress?range=7');
    assert.equal(progressAfterMgmt.body.summary.completed, 1);
    assert.equal(progressAfterMgmt.body.summary.skipped, 1);
    assert.equal(progressAfterMgmt.body.summary.missed, 0);
    assert.equal(progressAfterMgmt.body.summary.adherencePct, 50); // 1 completed / (1 completed + 1 skipped)
    assert.equal(progressAfterMgmt.body.goalProgress[0].outcome.pct, 17); // 2/12 = 17%, separate from 50% adherence!

    // === JOURNEY E: Accountability Circles & Strict Privacy ===
    const createCircle = await userAgent.post('/api/circles').send({
      name: 'Morning Readers',
      objective: 'Read consistently each morning',
      challengeTitle: 'December Consistency',
      challengeRules: 'Log 3x/wk'
    });
    assert.equal(createCircle.status, 201);
    const circleId = createCircle.body.circle.id;

    const invRes = await userAgent.post(`/api/circles/${circleId}/invitations`).send({ email: 'maya@goalsync.test' });
    assert.equal(invRes.status, 201);
    const invitationId = invRes.body.invitation.id;

    const mayaAgent = request.agent(app);
    assert.equal((await mayaAgent.post('/api/auth/login').send({ email: 'maya@goalsync.test', password: 'Secret123!' })).status, 200);
    assert.equal((await mayaAgent.post(`/api/circles/invitations/${invitationId}/respond`).send({ decision: 'accept' })).status, 200);

    // By default, Maya sees zero routines/goal titles/skip reasons for Alex
    const mayaBeforeOptIn = await mayaAgent.get('/api/circles');
    const alexMemberBefore = mayaBeforeOptIn.body.circles[0].members.find((m) => m.userId === alexId);
    assert.equal(alexMemberBefore.permittedCheckins.length, 0);
    assert.equal(JSON.stringify(mayaBeforeOptIn.body).includes('Private doctor visit'), false);
    assert.equal(JSON.stringify(mayaBeforeOptIn.body).includes('Private medical appointment'), false);

    // Unauthorized non-creator Maya cannot remove creator Alex
    const unauthRemove = await mayaAgent.delete(`/api/circles/${circleId}/members/${alexId}`);
    assert.equal(unauthRemove.status, 403);

    // Alex opts in to share Morning Reading status (goal title stays unshared)
    assert.equal(
      (await userAgent.put(`/api/circles/${circleId}/privacy`).send({
        shareRoutineStatus: true,
        shareGoalTitle: false,
        linkedRoutineIds: [routineId]
      })).status,
      200
    );
    const mayaAfterOptIn = await mayaAgent.get('/api/circles');
    const alexAfterOptIn = mayaAfterOptIn.body.circles[0].members.find((m) => m.userId === alexId);
    assert.equal(alexAfterOptIn.permittedCheckins.length, 2);
    assert.equal(alexAfterOptIn.permittedCheckins[0].goalTitle, null);
    assert.equal(JSON.stringify(mayaAfterOptIn.body).includes('Private doctor visit'), false);

    // === JOURNEY F: Profile Privacy Override, Timezone, Password Change, Logout ===
    const prefUpdate = await userAgent.put('/api/profile/preferences').send({
      timezone: 'America/New_York',
      dateFormat: 'DD/MM/YYYY',
      reminderPreference: '30 minutes before activity'
    });
    assert.equal(prefUpdate.status, 200);
    assert.equal(prefUpdate.body.profile.timezone, 'America/New_York');

    const privPrivate = await userAgent.put('/api/profile/privacy').send({
      privacyVisibility: 'private',
      privacyProgressLevel: 'status_only'
    });
    assert.equal(privPrivate.status, 200);

    // Global private overrides circle sharing immediately
    const mayaAfterGlobalPrivate = await mayaAgent.get('/api/circles');
    const alexHidden = mayaAfterGlobalPrivate.body.circles[0].members.find((m) => m.userId === alexId);
    assert.equal(alexHidden.permittedCheckins.length, 0);

    // Maya submits report for Admin review in Journey G
    const repRes = await mayaAgent.post(`/api/circles/${circleId}/reports`).send({
      reportedUserId: alexId,
      reason: 'Privacy boundary violation',
      details: 'Moderation check in E2E test.'
    });
    assert.equal(repRes.status, 201);
    const reportId = repRes.body.reportId;

    // Change password & verify logout blocks subsequent request
    assert.equal(
      (await userAgent.post('/api/profile/password').send({
        currentPassword: 'Password123!',
        newPassword: 'NewPassword123!',
        confirmNewPassword: 'NewPassword123!'
      })).status,
      200
    );
    assert.equal((await userAgent.post('/api/auth/logout')).status, 200);
    assert.equal((await userAgent.get('/api/today')).status, 401);

    // Log Alex back in with new password
    assert.equal((await userAgent.post('/api/auth/login').send({ email: 'alex@goalsync.test', password: 'NewPassword123!' })).status, 200);

    // === JOURNEY G: Admin RBAC + Moderation + User Suspension ===
    // Normal user gets 403 on Admin APIs
    assert.equal((await userAgent.get('/api/admin/overview')).status, 403);
    assert.equal((await userAgent.post(`/api/admin/reports/${reportId}/decision`).send({ decision: 'resolve', reason: 'Fail' })).status, 403);

    const adminAgent = request.agent(app);
    assert.equal((await adminAgent.post('/api/auth/login').send({ email: 'admin@goalsync.test', password: 'Secret123!' })).status, 200);

    const adminOverview = await adminAgent.get('/api/admin/overview');
    assert.equal(adminOverview.status, 200);
    assert.equal(adminOverview.body.metrics.totalUsers, 3);
    assert.equal(adminOverview.body.metrics.pendingReports, 1);

    // Resolve report + restrict circle
    const modRes = await adminAgent.post(`/api/admin/reports/${reportId}/decision`).send({
      decision: 'resolve',
      reason: 'Confirmed policy breach; circle restricted.',
      restrictCircle: true
    });
    assert.equal(modRes.status, 200);

    // Restricted circle hidden from normal users
    const mayaAfterRestrict = await mayaAgent.get('/api/circles');
    assert.equal(mayaAfterRestrict.body.circles.length, 0);

    // Suspend Alex -> active session immediately revoked (`401`) and subsequent login returns `403`
    const suspRes = await adminAgent.patch(`/api/admin/users/${alexId}/status`).send({
      status: 'Suspended',
      reason: 'Repeated moderation warning.'
    });
    assert.equal(suspRes.status, 200);
    assert.equal((await userAgent.get('/api/today')).status, 401);
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'alex@goalsync.test', password: 'NewPassword123!' })).status, 403);

    const activityRes = await adminAgent.get('/api/admin/activity');
    assert.equal(activityRes.status, 200);
    assert.equal(activityRes.body.logs.length, 2);
  });
});
