import { AppError } from '../utils/AppError.js';
import { addDaysIso, toIsoDate } from '../utils/dateUtils.js';
import { normalizeIsoDate } from './accountabilityAnalytics.js';

function getRolePermissions(role) {
  return {
    role,
    canSuspendUsers: role === 'SUPER_ADMIN',
    canModerateReports: role === 'SUPER_ADMIN' || role === 'MODERATOR',
    canRestrictCircles: role === 'SUPER_ADMIN' || role === 'MODERATOR',
    privateNotesExposed: false
  };
}

function sanitizeAdminReportRow(r) {
  return {
    id: Number(r.id),
    circleId: Number(r.circle_id),
    circleName: r.circle_name,
    reporterName: r.reporter_name || 'Member',
    reportedUserId: r.reported_user_id ? Number(r.reported_user_id) : null,
    reportedUserName: r.reported_user_name || null,
    reason: r.reason,
    details: r.details ?? null,
    status: r.status,
    moderationNote: r.moderation_note ?? null,
    reviewedByName: r.reviewed_by_name ?? null,
    reviewedAt: r.reviewed_at ?? null,
    createdAt: r.created_at ?? null
  };
}

function sanitizeAuditLogRow(a) {
  return {
    id: Number(a.id),
    adminUserId: Number(a.admin_user_id),
    adminName: a.admin_name || 'Administrator',
    adminRole: a.admin_role,
    action: a.action,
    targetType: a.target_type,
    targetId: a.target_id ? Number(a.target_id) : null,
    targetSummary: a.target_summary,
    reason: a.reason ?? null,
    createdAt: a.created_at ?? null
  };
}

export function createAdminService({ db, nowProvider = () => new Date() }) {
  async function getOverview({ adminUser }) {
    const todayIso = toIsoDate(nowProvider());
    const lookbackIso = addDaysIso(todayIso, -6);

    const allUsers = await db.query(
      `SELECT id, role, status, created_at FROM users`
    );
    const nonDeletedUsers = allUsers.filter((u) => u.status !== 'Deleted');
    const newRegistrations7d = nonDeletedUsers.filter((u) => {
      const d = normalizeIsoDate(u.created_at);
      return d && d >= lookbackIso && d <= todayIso;
    }).length;

    const recentOccUsers = await db.query(
      `SELECT DISTINCT user_id FROM activity_occurrences WHERE scheduled_date BETWEEN ? AND ?`,
      [lookbackIso, todayIso]
    );
    const activeUserSet = new Set(recentOccUsers.map((r) => Number(r.user_id)));
    const activeUsers7d = nonDeletedUsers.filter((u) => activeUserSet.has(Number(u.id))).length;

    const allCircles = await db.query(
      `SELECT id, name, objective, challenge_title, challenge_rules, challenge_start_date, challenge_end_date, status
       FROM circles
       ORDER BY created_at DESC, id DESC`
    );
    const activeCirclesCount = allCircles.filter((c) => c.status === 'Active').length;

    const reportRows = await db.query(
      `SELECT cr.*, c.name AS circle_name, ru.full_name AS reporter_name, tu.full_name AS reported_user_name, rv.full_name AS reviewed_by_name
       FROM circle_reports cr
       INNER JOIN circles c ON c.id = cr.circle_id
       INNER JOIN users ru ON ru.id = cr.reporter_id
       LEFT JOIN users tu ON tu.id = cr.reported_user_id
       LEFT JOIN users rv ON rv.id = cr.reviewed_by
       ORDER BY cr.created_at DESC, cr.id DESC`
    );
    const pendingReportsList = reportRows.filter((r) => r.status === 'Pending');

    const auditRows = await db.query(
      `SELECT al.*, u.full_name AS admin_name
       FROM admin_audit_logs al
       INNER JOIN users u ON u.id = al.admin_user_id
       ORDER BY al.created_at DESC, al.id DESC`
    );

    const challenges = allCircles
      .filter((c) => c.challenge_title && c.status !== 'Archived')
      .map((c) => ({
        circleId: Number(c.id),
        circleName: c.name,
        challengeTitle: c.challenge_title,
        challengeRules: c.challenge_rules ?? null,
        startDate: normalizeIsoDate(c.challenge_start_date),
        endDate: normalizeIsoDate(c.challenge_end_date),
        status: c.status
      }));

    return {
      admin: {
        id: adminUser.id,
        fullName: adminUser.fullName,
        email: adminUser.email,
        timezone: adminUser.timezone || 'UTC',
        dateFormat: adminUser.dateFormat || 'MMM D, YYYY',
        permissions: getRolePermissions(adminUser.role)
      },
      metrics: {
        totalUsers: nonDeletedUsers.length,
        activeAccounts: nonDeletedUsers.filter((u) => u.status === 'Active').length,
        suspendedAccounts: nonDeletedUsers.filter((u) => u.status === 'Suspended').length,
        activeUsers7d,
        newRegistrations7d,
        activeCircles: activeCirclesCount,
        pendingReports: pendingReportsList.length,
        totalAuditLogs: auditRows.length
      },
      pendingReportsPreview: pendingReportsList.slice(0, 5).map(sanitizeAdminReportRow),
      recentAuditLogs: auditRows.slice(0, 6).map(sanitizeAuditLogRow),
      challenges
    };
  }

  async function listUsers({ search = '', status = 'All', page = 1, limit = 20 }) {
    const userRows = await db.query(
      `SELECT id, full_name, email, role, status, onboarding_completed, created_at
       FROM users
       ORDER BY created_at DESC, id DESC`
    );

    const membershipRows = await db.query(
      `SELECT user_id, circle_id FROM circle_memberships WHERE status = 'Active'`
    );
    const circleCounts = new Map();
    for (const m of membershipRows) {
      const uid = Number(m.user_id);
      circleCounts.set(uid, (circleCounts.get(uid) || 0) + 1);
    }

    const occActivityRows = await db.query(
      `SELECT user_id, scheduled_date FROM activity_occurrences ORDER BY scheduled_date DESC`
    );
    const lastOccDateByUser = new Map();
    for (const o of occActivityRows) {
      const uid = Number(o.user_id);
      const d = normalizeIsoDate(o.scheduled_date);
      if (d && (!lastOccDateByUser.has(uid) || d > lastOccDateByUser.get(uid))) {
        lastOccDateByUser.set(uid, d);
      }
    }

    const q = search.trim().toLowerCase();
    const filtered = userRows.filter((u) => {
      if (status === 'All') {
        if (u.status === 'Deleted') return false;
      } else if (u.status !== status) {
        return false;
      }
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        String(u.id) === q
      );
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;
    const sliced = filtered.slice(startIdx, startIdx + limit);

    return {
      users: sliced.map((u) => {
        const uid = Number(u.id);
        return {
          id: uid,
          fullName: u.full_name,
          email: u.email,
          role: u.role,
          status: u.status,
          onboardingCompleted: Boolean(u.onboarding_completed),
          createdAt: u.created_at ?? null,
          circleCount: circleCounts.get(uid) || 0,
          lastActivityDate: lastOccDateByUser.get(uid) || null
        };
      }),
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages
      }
    };
  }

  async function getUserDetails({ userId }) {
    const userRows = await db.query(
      `SELECT id, full_name, email, role, status, onboarding_completed, timezone, date_format, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );
    if (userRows.length === 0) {
      throw new AppError(404, 'User account not found.', 'USER_NOT_FOUND');
    }
    const u = userRows[0];

    const goalRows = await db.query(`SELECT id, status FROM goals WHERE user_id = ?`, [userId]);
    const routineRows = await db.query(`SELECT id FROM routines WHERE user_id = ?`, [userId]);
    const memRows = await db.query(
      `SELECT cm.circle_id, cm.role, cm.status, c.name AS circle_name, c.status AS circle_status
       FROM circle_memberships cm
       INNER JOIN circles c ON c.id = cm.circle_id
       WHERE cm.user_id = ? AND cm.status = 'Active'`,
      [userId]
    );
    const sessionRows = await db.query(
      `SELECT id FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()`,
      [userId]
    );
    const againstRows = await db.query(
      `SELECT id FROM circle_reports WHERE reported_user_id = ?`,
      [userId]
    );
    const occRows = await db.query(
      `SELECT scheduled_date FROM activity_occurrences WHERE user_id = ? ORDER BY scheduled_date DESC LIMIT 1`,
      [userId]
    );

    return {
      user: {
        id: Number(u.id),
        fullName: u.full_name,
        email: u.email,
        role: u.role,
        status: u.status,
        onboardingCompleted: Boolean(u.onboarding_completed),
        timezone: u.timezone ?? 'UTC',
        dateFormat: u.date_format ?? 'MMM D, YYYY',
        createdAt: u.created_at ?? null,
        goalsCount: goalRows.length,
        activeGoalsCount: goalRows.filter((g) => g.status === 'Active').length,
        pausedGoalsCount: goalRows.filter((g) => g.status === 'Paused').length,
        archivedGoalsCount: goalRows.filter((g) => g.status === 'Archived').length,
        routinesCount: routineRows.length,
        activeCirclesCount: memRows.length,
        circles: memRows.map((m) => ({
          id: Number(m.circle_id),
          name: m.circle_name,
          memberRole: m.role,
          status: m.circle_status
        })),
        activeSessionsCount: sessionRows.length,
        reportsAgainstCount: againstRows.length,
        lastActivityDate: normalizeIsoDate(occRows[0]?.scheduled_date) || null
      }
    };
  }

  async function updateUserStatus({ adminUser, targetUserId, status, reason }) {
    if (adminUser.role !== 'SUPER_ADMIN') {
      throw new AppError(403, 'Only Super Admins can suspend or restore user accounts.', 'FORBIDDEN');
    }
    if (targetUserId === adminUser.id) {
      throw new AppError(400, 'You cannot suspend or alter your own admin account.', 'CANNOT_MODIFY_SELF');
    }

    return db.withTransaction(async (tx) => {
      const rows = await tx.query(
        `SELECT id, full_name, email, role, status FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
        [targetUserId]
      );
      if (rows.length === 0) {
        throw new AppError(404, 'User account not found.', 'USER_NOT_FOUND');
      }
      const target = rows[0];
      if (target.status === 'Deleted') {
        throw new AppError(409, 'Deleted accounts cannot be modified.', 'ACCOUNT_DELETED');
      }

      await tx.query(
        `UPDATE users SET status = ? WHERE id = ?`,
        [status, targetUserId]
      );

      if (status === 'Suspended') {
        await tx.query(
          `UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP()
           WHERE user_id = ? AND revoked_at IS NULL`,
          [targetUserId]
        );
      }

      const actionLabel = status === 'Suspended' ? 'Suspended account' : 'Restored account';
      await tx.query(
        `INSERT INTO admin_audit_logs
          (admin_user_id, admin_role, action, target_type, target_id, target_summary, reason)
         VALUES (?, ?, ?, 'user', ?, ?, ?)`,
        [adminUser.id, adminUser.role, actionLabel, targetUserId, target.email, reason]
      );

      return {
        user: {
          id: Number(target.id),
          fullName: target.full_name,
          email: target.email,
          role: target.role,
          status
        },
        message: `${target.full_name} account set to ${status}.`
      };
    });
  }

  async function listCircles({ status = 'All', search = '' }) {
    const circleRows = await db.query(
      `SELECT id, name, objective, challenge_title, challenge_rules, status, created_at
       FROM circles
       ORDER BY created_at DESC, id DESC`
    );

    const memberRows = await db.query(
      `SELECT circle_id, role FROM circle_memberships WHERE status = 'Active'`
    );
    const memberCountMap = new Map();
    const adminCountMap = new Map();
    for (const m of memberRows) {
      const cid = Number(m.circle_id);
      memberCountMap.set(cid, (memberCountMap.get(cid) || 0) + 1);
      if (m.role && ['CREATOR', 'MODERATOR'].includes(String(m.role).toUpperCase())) {
        adminCountMap.set(cid, (adminCountMap.get(cid) || 0) + 1);
      }
    }

    const pendingReportRows = await db.query(
      `SELECT circle_id, reason FROM circle_reports WHERE status = 'Pending'`
    );
    const pendingByCircle = new Map();
    for (const r of pendingReportRows) {
      const cid = Number(r.circle_id);
      if (!pendingByCircle.has(cid)) pendingByCircle.set(cid, []);
      pendingByCircle.get(cid).push(r.reason);
    }

    const mapped = circleRows.map((c) => {
      const cid = Number(c.id);
      const pendingReasons = pendingByCircle.get(cid) || [];
      return {
        id: cid,
        name: c.name,
        objective: c.objective,
        challengeTitle: c.challenge_title ?? null,
        challengeRules: c.challenge_rules ?? null,
        status: c.status,
        createdAt: c.created_at ?? null,
        memberCount: memberCountMap.get(cid) || 0,
        moderatorCount: adminCountMap.get(cid) || 0,
        pendingReportsCount: pendingReasons.length,
        reportSummary:
          pendingReasons.length > 0
            ? `${pendingReasons.length} pending ${pendingReasons.length === 1 ? 'report' : 'reports'} (${pendingReasons[0]})`
            : 'No open reports'
      };
    });

    const q = search.trim().toLowerCase();
    const filtered = mapped.filter((c) => {
      if (status === 'Reported' && c.pendingReportsCount === 0) return false;
      if (status !== 'All' && status !== 'Reported' && c.status !== status) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.objective.toLowerCase().includes(q) ||
        (c.challengeTitle && c.challengeTitle.toLowerCase().includes(q)) ||
        String(c.id) === q
      );
    });

    return { circles: filtered };
  }

  async function updateCircleStatus({ adminUser, circleId, status, reason }) {
    if (adminUser.role !== 'SUPER_ADMIN' && adminUser.role !== 'MODERATOR') {
      throw new AppError(403, 'You do not have permission to modify circle status.', 'FORBIDDEN');
    }

    return db.withTransaction(async (tx) => {
      const rows = await tx.query(
        `SELECT id, name, status FROM circles WHERE id = ? LIMIT 1 FOR UPDATE`,
        [circleId]
      );
      if (rows.length === 0) {
        throw new AppError(404, 'Circle not found.', 'CIRCLE_NOT_FOUND');
      }
      const circle = rows[0];
      if (circle.status === 'Archived') {
        throw new AppError(409, 'Archived circles cannot be reopened.', 'CIRCLE_ARCHIVED');
      }

      await tx.query(
        `UPDATE circles SET status = ? WHERE id = ?`,
        [status, circleId]
      );

      const actionLabel = status === 'Restricted' ? 'Restricted circle' : 'Restored circle';
      await tx.query(
        `INSERT INTO admin_audit_logs
          (admin_user_id, admin_role, action, target_type, target_id, target_summary, reason)
         VALUES (?, ?, ?, 'circle', ?, ?, ?)`,
        [adminUser.id, adminUser.role, actionLabel, circleId, circle.name, reason]
      );

      return {
        circle: { id: Number(circle.id), name: circle.name, status },
        message: `Circle "${circle.name}" set to ${status}.`
      };
    });
  }

  async function listReports({ status = 'All' }) {
    const rows = await db.query(
      `SELECT cr.*, c.name AS circle_name, ru.full_name AS reporter_name, tu.full_name AS reported_user_name, rv.full_name AS reviewed_by_name
       FROM circle_reports cr
       INNER JOIN circles c ON c.id = cr.circle_id
       INNER JOIN users ru ON ru.id = cr.reporter_id
       LEFT JOIN users tu ON tu.id = cr.reported_user_id
       LEFT JOIN users rv ON rv.id = cr.reviewed_by
       ORDER BY cr.created_at DESC, cr.id DESC`
    );

    const filtered = rows
      .filter((r) => status === 'All' || r.status === status)
      .map(sanitizeAdminReportRow);

    return { reports: filtered };
  }

  async function decideReport({ adminUser, reportId, decision, reason, restrictCircle = false }) {
    if (adminUser.role !== 'SUPER_ADMIN' && adminUser.role !== 'MODERATOR') {
      throw new AppError(403, 'You do not have permission to resolve moderation reports.', 'FORBIDDEN');
    }

    return db.withTransaction(async (tx) => {
      const rows = await tx.query(
        `SELECT cr.*, c.name AS circle_name
         FROM circle_reports cr
         INNER JOIN circles c ON c.id = cr.circle_id
         WHERE cr.id = ? LIMIT 1 FOR UPDATE`,
        [reportId]
      );
      if (rows.length === 0) {
        throw new AppError(404, 'Moderation report not found.', 'REPORT_NOT_FOUND');
      }
      const report = rows[0];
      if (report.status !== 'Pending') {
        throw new AppError(409, 'This report has already been reviewed.', 'REPORT_ALREADY_REVIEWED');
      }

      const nextStatus = decision === 'resolve' ? 'Resolved' : 'Dismissed';
      await tx.query(
        `UPDATE circle_reports
         SET status = ?, moderation_note = ?, reviewed_by = ?, reviewed_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [nextStatus, reason, adminUser.id, reportId]
      );

      if (decision === 'resolve' && restrictCircle) {
        await tx.query(
          `UPDATE circles SET status = 'Restricted' WHERE id = ? AND status = 'Active'`,
          [report.circle_id]
        );
      }

      const actionLabel =
        decision === 'resolve'
          ? restrictCircle
            ? 'Resolved report & restricted circle'
            : 'Resolved report'
          : 'Dismissed report';

      await tx.query(
        `INSERT INTO admin_audit_logs
          (admin_user_id, admin_role, action, target_type, target_id, target_summary, reason)
         VALUES (?, ?, ?, 'report', ?, ?, ?)`,
        [
          adminUser.id,
          adminUser.role,
          actionLabel,
          reportId,
          `${report.circle_name} — ${report.reason}`,
          reason
        ]
      );

      return {
        reportId: Number(reportId),
        status: nextStatus,
        message: `Report marked as ${nextStatus}.`
      };
    });
  }

  async function listAuditLogs({ targetType = 'All', search = '' } = {}) {
    const rows = await db.query(
      `SELECT al.*, u.full_name AS admin_name
       FROM admin_audit_logs al
       INNER JOIN users u ON u.id = al.admin_user_id
       ORDER BY al.created_at DESC, al.id DESC`
    );
    const q = search.trim().toLowerCase();
    const filtered = rows
      .filter((r) => {
        if (targetType !== 'All' && r.target_type !== targetType) return false;
        if (!q) return true;
        return (
          (r.action || '').toLowerCase().includes(q) ||
          (r.target_summary || '').toLowerCase().includes(q) ||
          (r.reason || '').toLowerCase().includes(q) ||
          (r.admin_name || '').toLowerCase().includes(q)
        );
      })
      .map(sanitizeAuditLogRow);
    return {
      logs: filtered
    };
  }

  return {
    getOverview,
    listUsers,
    getUserDetails,
    updateUserStatus,
    listCircles,
    updateCircleStatus,
    listReports,
    decideReport,
    listAuditLogs
  };
}
