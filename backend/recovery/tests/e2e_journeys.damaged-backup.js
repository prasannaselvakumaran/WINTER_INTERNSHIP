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
      const normalized = sql.replace(/\s+/g, ' ').trim();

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
      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP() WHERE token_jti = ?')) {
        const sess = state.sessions.find((s) => s.token_jti === params[0] && s.revoked_at === null);
        if (sess) sess.revoked_at = new Date().toISOString();
        return { affectedRows: sess ? 1 : 0 };
      }
      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND token_jti != ?')) {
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
      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ?')) {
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
      if (normalized.startsWith('UPDATE users SET onboarding_completed = 1')) {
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