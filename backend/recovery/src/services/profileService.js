import { AppError } from '../utils/AppError.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

export function sanitizeFullProfile(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    status: row.status,
    onboardingCompleted: Boolean(row.onboarding_completed),
    timezone: row.timezone ?? 'UTC',
    dateFormat: row.date_format ?? 'MMM D, YYYY',
    reminderPreference: row.reminder_preference ?? '15 minutes before activity',
    notifyUpcoming: row.notify_upcoming === undefined ? true : Boolean(row.notify_upcoming),
    notifyMissed: row.notify_missed === undefined ? true : Boolean(row.notify_missed),
    notifyWeekly: row.notify_weekly === undefined ? true : Boolean(row.notify_weekly),
    notifyPartner: row.notify_partner === undefined ? true : Boolean(row.notify_partner),
    notifyCircles: row.notify_circles === undefined ? false : Boolean(row.notify_circles),
    privacyVisibility: row.privacy_visibility ?? 'circles_and_partner',
    privacyProgressLevel: row.privacy_progress_level ?? 'status_only',
    createdAt: row.created_at ?? null
  };
}

export function createProfileService({ db, config }) {
  async function loadUserProfileRow(userId, queryRunner = db) {
    const rows = await queryRunner.query(
      `SELECT id, full_name, email, role, status, onboarding_completed, timezone, date_format,
              reminder_preference, notify_upcoming, notify_missed, notify_weekly,
              notify_partner, notify_circles, privacy_visibility, privacy_progress_level, created_at
       FROM users
       WHERE id = ? LIMIT 1`,
      [userId]
    );
    if (rows.length === 0 || rows[0].status === 'Deleted') {
      throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    }
    return rows[0];
  }

  async function getSettings({ userId, currentJti }) {
    const userRow = await loadUserProfileRow(userId);
    const sessionRows = await db.query(
      `SELECT id, token_jti, user_agent, ip_address, created_at, expires_at
       FROM user_sessions
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()
       ORDER BY created_at DESC, id DESC`,
      [userId]
    );

    return {
      profile: sanitizeFullProfile(userRow),
      sessions: sessionRows.map((s) => ({
        id: Number(s.id),
        userAgent: s.user_agent || 'Web browser session',
        ipAddress: s.ip_address || null,
        createdAt: s.created_at,
        expiresAt: s.expires_at,
        isCurrent: Boolean(currentJti && s.token_jti === currentJti)
      })),
      capabilities: {
        inAppReminders: true,
        emailDelivery: false,
        pushDelivery: false
      }
    };
  }

  async function updateProfileInfo({ userId, data }) {
    return db.withTransaction(async (tx) => {
      await loadUserProfileRow(userId, tx);

      const existingEmail = await tx.query(
        `SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ? LIMIT 1`,
        [data.email, userId]
      );
      if (existingEmail.length > 0) {
        throw new AppError(
          409,
          'An account with this email address already exists.',
          'EMAIL_ALREADY_EXISTS',
          { email: 'An account with this email address already exists.' }
        );
      }

      await tx.query(
        `UPDATE users SET full_name = ?, email = ? WHERE id = ?`,
        [data.fullName, data.email, userId]
      );

      const updated = await loadUserProfileRow(userId, tx);
      return {
        profile: sanitizeFullProfile(updated),
        message: 'Profile updated.'
      };
    });
  }

  async function updatePreferences({ userId, data }) {
    await loadUserProfileRow(userId);
    await db.query(
      `UPDATE users
       SET timezone = ?, date_format = ?, reminder_preference = ?
       WHERE id = ?`,
      [data.timezone, data.dateFormat, data.reminderPreference, userId]
    );
    const updated = await loadUserProfileRow(userId);
    return {
      profile: sanitizeFullProfile(updated),
      message: 'Preferences saved.'
    };
  }

  async function updateNotifications({ userId, data }) {
    await loadUserProfileRow(userId);
    await db.query(
      `UPDATE users
       SET notify_upcoming = ?, notify_missed = ?, notify_weekly = ?, notify_partner = ?, notify_circles = ?
       WHERE id = ?`,
      [
        data.notifyUpcoming ? 1 : 0,
        data.notifyMissed ? 1 : 0,
        data.notifyWeekly ? 1 : 0,
        data.notifyPartner ? 1 : 0,
        data.notifyCircles ? 1 : 0,
        userId
      ]
    );
    const updated = await loadUserProfileRow(userId);
    return {
      profile: sanitizeFullProfile(updated),
      message: 'Notification settings updated.'
    };
  }

  async function updatePrivacy({ userId, data }) {
    await loadUserProfileRow(userId);
    await db.query(
      `UPDATE users
       SET privacy_visibility = ?, privacy_progress_level = ?
       WHERE id = ?`,
      [data.privacyVisibility, data.privacyProgressLevel, userId]
    );
    const updated = await loadUserProfileRow(userId);
    return {
      profile: sanitizeFullProfile(updated),
      message: 'Privacy preferences saved.'
    };
  }

  async function changePassword({ userId, currentJti, currentPassword, newPassword }) {
    return db.withTransaction(async (tx) => {
      const rows = await tx.query(
        `SELECT id, password_hash, status FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
        [userId]
      );
      const userRow = rows[0];
      if (!userRow || userRow.status === 'Deleted') {
        throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
      }

      const valid = await verifyPassword(currentPassword, userRow.password_hash);
      if (!valid) {
        throw new AppError(
          401,
          'Current password is incorrect.',
          'INVALID_CURRENT_PASSWORD',
          { currentPassword: 'Current password is incorrect.' }
        );
      }

      const nextHash = await hashPassword(newPassword, config.auth.bcryptRounds);
      await tx.query(
        `UPDATE users SET password_hash = ? WHERE id = ?`,
        [nextHash, userId]
      );

      // Revoke any other active sessions for hygiene while keeping current session valid
      if (currentJti) {
        await tx.query(
          `UPDATE user_sessions
           SET revoked_at = UTC_TIMESTAMP()
           WHERE user_id = ? AND token_jti != ? AND revoked_at IS NULL`,
          [userId, currentJti]
        );
      }

      return {
        message: 'Password updated. Other browser sessions were signed out.'
      };
    });
  }

  async function revokeOtherSessions({ userId, currentJti }) {
    const result = await db.query(
      `UPDATE user_sessions
       SET revoked_at = UTC_TIMESTAMP()
       WHERE user_id = ? AND token_jti != ? AND revoked_at IS NULL`,
      [userId, currentJti || '']
    );
    return {
      revokedCount: Number(result?.affectedRows ?? 0),
      message: 'All other sessions signed out.'
    };
  }

  async function exportUserData({ userId }) {
    const profileRow = await loadUserProfileRow(userId);
    const goals = await db.query(
      `SELECT id, title, description, category, priority, target_date, status, outcome_summary, outcome_current, outcome_target, outcome_unit
       FROM goals WHERE user_id = ? ORDER BY created_at DESC`,
      [userId]
    );
    const routines = await db.query(
      `SELECT id, goal_id, name, schedule_type, scheduled_days, weekly_target, preferred_time, expected_minutes, minimum_effort, status
       FROM routines WHERE user_id = ? ORDER BY created_at ASC`,
      [userId]
    );
    const occurrences = await db.query(
      `SELECT id, routine_id, goal_id, scheduled_date, scheduled_time, expected_minutes, status, actual_minutes, actual_detail, skip_reason
       FROM activity_occurrences WHERE user_id = ? ORDER BY scheduled_date DESC`,
      [userId]
    );
    const reflections = await db.query(
      `SELECT week_start_date, went_well, barriers, schedule_realistic, next_week_change
       FROM weekly_reflections WHERE user_id = ? ORDER BY week_start_date DESC`,
      [userId]
    );

    return {
      exportedAt: new Date().toISOString(),
      profile: sanitizeFullProfile(profileRow),
      goals,
      routines,
      activityOccurrences: occurrences,
      weeklyReflections: reflections
    };
  }

  async function deleteAccount({ userId, currentPassword }) {
    return db.withTransaction(async (tx) => {
      const rows = await tx.query(
        `SELECT id, password_hash, status FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
        [userId]
      );
      const userRow = rows[0];
      if (!userRow || userRow.status === 'Deleted') {
        throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
      }

      const valid = await verifyPassword(currentPassword, userRow.password_hash);
      if (!valid) {
        throw new AppError(
          401,
          'Current password is incorrect.',
          'INVALID_CURRENT_PASSWORD',
          { currentPassword: 'Current password is incorrect.' }
        );
      }

      // 1. Revoke all sessions immediately
      await tx.query(
        `UPDATE user_sessions
         SET revoked_at = UTC_TIMESTAMP()
         WHERE user_id = ? AND revoked_at IS NULL`,
        [userId]
      );

      // 2. Clean accountability partner links
      await tx.query(
        `DELETE FROM accountability_partners WHERE user_id = ? OR partner_user_id = ?`,
        [userId, userId]
      );

      // 3. Hand over CREATOR role or archive owned circles cleanly before removing membership
      const ownedCircles = await tx.query(
        `SELECT cm.circle_id
         FROM circle_memberships cm
         INNER JOIN circles c ON c.id = cm.circle_id
         WHERE cm.user_id = ? AND cm.status = 'Active' AND cm.role = 'CREATOR' AND c.status = 'Active'`,
        [userId]
      );

      for (const row of ownedCircles) {
        const remaining = await tx.query(
          `SELECT id, user_id
           FROM circle_memberships
           WHERE circle_id = ? AND user_id != ? AND status = 'Active'
           ORDER BY joined_at ASC, id ASC LIMIT 1`,
          [row.circle_id, userId]
        );
        if (remaining.length > 0) {
          await tx.query(
            `UPDATE circle_memberships SET role = 'CREATOR' WHERE id = ?`,
            [remaining[0].id]
          );
          await tx.query(
            `UPDATE circles SET creator_id = ? WHERE id = ?`,
            [remaining[0].user_id, row.circle_id]
          );
        } else {
          await tx.query(
            `UPDATE circles SET status = 'Archived' WHERE id = ?`,
            [row.circle_id]
          );
        }
      }

      await tx.query(
        `UPDATE circle_memberships
         SET status = 'Removed', share_routine_status = FALSE, share_goal_title = FALSE, linked_routine_ids = ?, left_at = UTC_TIMESTAMP()
         WHERE user_id = ? AND status = 'Active'`,
        [JSON.stringify([]), userId]
      );

      // 4. Delete personal goals, routines, activity logs, reflections, and tokens
      await tx.query(`DELETE FROM weekly_reflections WHERE user_id = ?`, [userId]);
      await tx.query(`DELETE FROM password_reset_tokens WHERE user_id = ?`, [userId]);
      await tx.query(`DELETE FROM goals WHERE user_id = ?`, [userId]);

      // 5. Anonymize user record cleanly to preserve foreign keys safely (e.g., moderation logs)
      const anonymizedEmail = `deleted-${userId}-${Date.now()}@deleted.local`;
      await tx.query(
        `UPDATE users
         SET full_name = 'Deleted User', email = ?, status = 'Deleted'
         WHERE id = ?`,
        [anonymizedEmail, userId]
      );

      return {
        ok: true,
        message: 'Your account has been permanently deleted.'
      };
    });
  }

  return {
    getSettings,
    updateProfileInfo,
    updatePreferences,
    updateNotifications,
    updatePrivacy,
    changePassword,
    revokeOtherSessions,
    exportUserData,
    deleteAccount
  };
}
