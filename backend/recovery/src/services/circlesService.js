import crypto from 'node:crypto';
import { AppError } from '../utils/AppError.js';
import { addDaysIso, getZonedDateAndMinutes } from '../utils/dateUtils.js';
import { normalizeIsoDate } from './accountabilityAnalytics.js';

function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function generateInviteCode() {
  const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
  const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `GS-${partA}-${partB}`;
}

/**
 * Project ONLY permitted activity status information for a member.
 * Explicitly strips skip_reason, private actual_detail notes, personal reflections,
 * and unshared goal titles.
 */
function buildPermittedCheckins({
  membershipRow,
  memberOccurrences,
  routinesById,
  goalsById
}) {
  if (membershipRow.privacy_visibility === 'private') {
    return [];
  }
  const shareRoutine = Boolean(membershipRow.share_routine_status);
  const shareGoal = Boolean(membershipRow.share_goal_title);
  const progressLevel = membershipRow.privacy_progress_level ?? 'status_and_routine';
  const isStatusOnly = progressLevel === 'status_only';
  const linkedIds = new Set(parseJsonArray(membershipRow.linked_routine_ids).map(Number));

  if (!shareRoutine || linkedIds.size === 0) {
    return [];
  }

  return memberOccurrences
    .filter((occ) => {
      if (!linkedIds.has(Number(occ.routine_id))) return false;
      return (
        occ.status === 'Completed' ||
        occ.status === 'Minimum completed' ||
        occ.status === 'Partially completed' ||
        occ.status === 'Rescheduled' ||
        occ.status === 'Skipped'
      );
    })
    .slice(0, 6)
    .map((occ) => {
      const routine = routinesById.get(Number(occ.routine_id));
      const goal = goalsById.get(Number(occ.goal_id));
      return {
        occurrenceId: Number(occ.id),
        routineId: Number(occ.routine_id),
        routineName: isStatusOnly
          ? 'Shared activity (status only)'
          : routine?.name || 'Shared routine',
        goalTitle: !isStatusOnly && shareGoal ? goal?.title || null : null,
        scheduledDate: normalizeIsoDate(occ.scheduled_date),
        status: occ.status
      };
    });
}

export function createCirclesService({ db, nowProvider = () => new Date() }) {
  async function requireActiveMembership(queryRunner, { circleId, userId }) {
    const rows = await queryRunner.query(
      `SELECT cm.*, c.name AS circle_name, c.status AS circle_status, c.creator_id
       FROM circle_memberships cm
       INNER JOIN circles c ON c.id = cm.circle_id
       WHERE cm.circle_id = ? AND cm.user_id = ? AND cm.status = 'Active' AND c.status = 'Active'
       LIMIT 1`,
      [circleId, userId]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'Circle not found.', 'CIRCLE_NOT_FOUND');
    }
    return rows[0];
  }

  function requireCreatorRole(membership) {
    if (membership.role !== 'CREATOR') {
      throw new AppError(
        403,
        'Only the circle creator can manage members and invitations.',
        'FORBIDDEN'
      );
    }
  }

  async function listWorkspace({ userId, userEmail, userTimezone = 'UTC' }) {
    const todayIso = getZonedDateAndMinutes(nowProvider(), userTimezone).isoDate;
    const lookbackIso = addDaysIso(todayIso, -6);

    const userRows = await db.query(
      `SELECT id, full_name, email FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );
    if (userRows.length === 0) {
      throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    }

    // Active circles the authenticated user belongs to
    const myCircleRows = await db.query(
      `SELECT c.*, cm.role AS viewer_role, cm.share_routine_status, cm.share_goal_title, cm.linked_routine_ids
       FROM circles c
       INNER JOIN circle_memberships cm ON cm.circle_id = c.id
       WHERE cm.user_id = ? AND cm.status = 'Active' AND c.status = 'Active'
       ORDER BY c.created_at DESC, c.id DESC`,
      [userId]
    );

    const circleIds = myCircleRows.map((c) => Number(c.id));

    // Pending inbound invitations for this user
    const pendingInviteRows = await db.query(
      `SELECT ci.id, ci.circle_id, ci.invitee_email, ci.created_at,
              c.name AS circle_name, c.objective AS circle_objective,
              u.full_name AS inviter_name
       FROM circle_invitations ci
       INNER JOIN circles c ON c.id = ci.circle_id
       INNER JOIN users u ON u.id = ci.inviter_id
       WHERE ci.status = 'Pending'
         AND c.status = 'Active'
         AND (ci.invitee_user_id = ? OR LOWER(ci.invitee_email) = LOWER(?))
       ORDER BY ci.created_at DESC, ci.id DESC`,
      [userId, userEmail]
    );

    // User's own non-archived routines for explicit privacy linking controls
    const viewerRoutineRows = await db.query(
      `SELECT r.id, r.goal_id, r.name, r.weekly_target, r.status, g.title AS goal_title
       FROM routines r
       INNER JOIN goals g ON g.id = r.goal_id
       WHERE r.user_id = ? AND r.status != 'Archived' AND g.status != 'Archived'
       ORDER BY r.created_at ASC, r.id ASC`,
      [userId]
    );

    // Partner link for viewer
    const partnerRows = await db.query(
      `SELECT ap.partner_user_id, ap.circle_id, u.full_name AS partner_name, c.name AS circle_name
       FROM accountability_partners ap
       INNER JOIN users u ON u.id = ap.partner_user_id
       INNER JOIN circles c ON c.id = ap.circle_id
       WHERE ap.user_id = ? AND c.status = 'Active'
       LIMIT 1`,
      [userId]
    );
    const activePartnerLink = partnerRows[0] || null;

    if (circleIds.length === 0) {
      return {
        circles: [],
        pendingInvitations: pendingInviteRows.map((inv) => ({
          id: Number(inv.id),
          circleId: Number(inv.circle_id),
          circleName: inv.circle_name,
          circleObjective: inv.circle_objective,
          inviterName: inv.inviter_name,
          createdAt: inv.created_at
        })),
        partner: null,
        userRoutines: viewerRoutineRows.map((r) => ({
          id: Number(r.id),
          goalId: Number(r.goal_id),
          name: r.name,
          goalTitle: r.goal_title,
          weeklyTarget: Number(r.weekly_target),
          status: r.status
        }))
      };
    }

    // Load active memberships across user's circles along with global privacy preferences
    const allMemberRows = await db.query(
      `SELECT cm.*, u.full_name, u.privacy_visibility, u.privacy_progress_level
       FROM circle_memberships cm
       INNER JOIN users u ON u.id = cm.user_id
       WHERE cm.circle_id IN (${circleIds.map(() => '?').join(',')}) AND cm.status = 'Active'
       ORDER BY cm.role ASC, cm.joined_at ASC, cm.id ASC`,
      circleIds
    );

    // Count members for pending invite banners as well
    const pendingCircleIds = pendingInviteRows.map((p) => Number(p.circle_id));
    const pendingMemberCounts = new Map();
    if (pendingCircleIds.length > 0) {
      const pCountRows = await db.query(
        `SELECT circle_id, user_id
         FROM circle_memberships
         WHERE circle_id IN (${pendingCircleIds.map(() => '?').join(',')}) AND status = 'Active'`,
        pendingCircleIds
      );
      for (const row of pCountRows) {
        const cid = Number(row.circle_id);
        pendingMemberCounts.set(cid, (pendingMemberCounts.get(cid) || 0) + 1);
      }
    }

    // Load routines/goals/occurrences ONLY for members who explicitly share and are not globally private
    const sharingUserIds = Array.from(
      new Set(
        allMemberRows
          .filter(
            (m) =>
              m.privacy_visibility !== 'private' &&
              Boolean(m.share_routine_status) &&
              parseJsonArray(m.linked_routine_ids).length > 0
          )
          .map((m) => Number(m.user_id))
      )
    );

    const routinesById = new Map();
    const goalsById = new Map();
    const occsByUser = new Map();

    if (sharingUserIds.length > 0) {
      const sharedRoutineRows = await db.query(
        `SELECT id, goal_id, user_id, name, weekly_target, status
         FROM routines
         WHERE user_id IN (${sharingUserIds.map(() => '?').join(',')}) AND status = 'Active'`,
        sharingUserIds
      );
      for (const r of sharedRoutineRows) {
        routinesById.set(Number(r.id), r);
      }

      const sharedGoalRows = await db.query(
        `SELECT id, user_id, title
         FROM goals
         WHERE user_id IN (${sharingUserIds.map(() => '?').join(',')})`,
        sharingUserIds
      );
      for (const g of sharedGoalRows) {
        goalsById.set(Number(g.id), g);
      }

      const occRows = await db.query(
        `SELECT id, routine_id, goal_id, user_id, scheduled_date, status
         FROM activity_occurrences
         WHERE user_id IN (${sharingUserIds.map(() => '?').join(',')})
           AND scheduled_date BETWEEN ? AND ?
         ORDER BY scheduled_date DESC, id DESC`,
        [...sharingUserIds, lookbackIso, todayIso]
      );
      for (const o of occRows) {
        const uid = Number(o.user_id);
        if (!occsByUser.has(uid)) occsByUser.set(uid, []);
        occsByUser.get(uid).push(o);
      }
    }

    // Load circle updates (voluntary shares, encouragements, update requests, system logs)
    const updateRows = await db.query(
      `SELECT cu.*, u.full_name AS author_name, tu.full_name AS target_name
       FROM circle_updates cu
       INNER JOIN users u ON u.id = cu.user_id
       LEFT JOIN users tu ON tu.id = cu.target_user_id
       WHERE cu.circle_id IN (${circleIds.map(() => '?').join(',')})
       ORDER BY cu.created_at DESC, cu.id DESC`,
      circleIds
    );

    // Load pending sent invitations ONLY for circles where viewer is CREATOR
    const creatorCircleIds = myCircleRows
      .filter((c) => c.viewer_role === 'CREATOR')
      .map((c) => Number(c.id));

    const sentInviteRows =
      creatorCircleIds.length > 0
        ? await db.query(
            `SELECT id, circle_id, invitee_email, created_at
             FROM circle_invitations
             WHERE circle_id IN (${creatorCircleIds.map(() => '?').join(',')}) AND status = 'Pending'
             ORDER BY created_at DESC, id DESC`,
            creatorCircleIds
          )
        : [];

    let partnerCard = null;
    const circles = myCircleRows.map((c) => {
      const cid = Number(c.id);
      const circleMembersRaw = allMemberRows.filter((m) => Number(m.circle_id) === cid);

      let sharingMembersCount = 0;
      let sharedCheckinsCount = 0;
      let qualifyingCheckinsCount = 0;

      const members = circleMembersRaw.map((m) => {
        const memberUserId = Number(m.user_id);
        const isSelf = memberUserId === userId;
        const linkedIds = parseJsonArray(m.linked_routine_ids).map(Number);
        const isGloballyPrivate = m.privacy_visibility === 'private';
        const progressLevel = m.privacy_progress_level ?? 'status_and_routine';
        const shareRoutine = !isGloballyPrivate && Boolean(m.share_routine_status);
        const shareGoal = !isGloballyPrivate && progressLevel !== 'status_only' && Boolean(m.share_goal_title);
        const permittedCheckins = buildPermittedCheckins({
          membershipRow: m,
          memberOccurrences: occsByUser.get(memberUserId) || [],
          routinesById,
          goalsById
        });

        if (shareRoutine && linkedIds.length > 0) {
          sharingMembersCount += 1;
          sharedCheckinsCount += permittedCheckins.length;
          qualifyingCheckinsCount += permittedCheckins.filter(
            (chk) => chk.status === 'Completed' || chk.status === 'Minimum completed'
          ).length;
        }

        const isPartner =
          Boolean(activePartnerLink) &&
          Number(activePartnerLink.partner_user_id) === memberUserId &&
          Number(activePartnerLink.circle_id) === cid;

        let summaryNote;
        if (isGloballyPrivate) {
          summaryNote = 'Completely private (profile privacy setting)';
        } else if (!shareRoutine || linkedIds.length === 0) {
          summaryNote = 'Private mode (not sharing routines)';
        } else if (progressLevel === 'status_only') {
          summaryNote = `Sharing completion status only (${linkedIds.length} ${linkedIds.length === 1 ? 'routine' : 'routines'})`;
        } else {
          summaryNote = `Sharing ${linkedIds.length} ${linkedIds.length === 1 ? 'routine' : 'routines'}`;
        }
        if (m.role === 'CREATOR') {
          summaryNote = `${summaryNote} · Creator`;
        }

        if (isPartner && !partnerCard) {
          let sharedRoutineNames = [];
          if (shareRoutine && linkedIds.length > 0) {
            if (progressLevel === 'status_only') {
              sharedRoutineNames = ['Completion status shared (routine names hidden by privacy setting)'];
            } else {
              sharedRoutineNames = linkedIds
                .map((rid) => routinesById.get(rid))
                .filter(Boolean)
                .map((r) => `${r.name} (${r.weekly_target}x/wk)`);
            }
          }
          partnerCard = {
            userId: memberUserId,
            fullName: m.full_name,
            circleId: cid,
            circleName: c.name,
            status: 'Active',
            sharingEnabled: shareRoutine && linkedIds.length > 0,
            sharedCommitments: sharedRoutineNames,
            recentCheckins: permittedCheckins.slice(0, 3)
          };
        }

        return {
          membershipId: Number(m.id),
          userId: memberUserId,
          fullName: m.full_name,
          role: m.role,
          isSelf,
          isPartner,
          shareRoutineStatus: shareRoutine,
          shareGoalTitle: shareGoal,
          sharedRoutineCount: shareRoutine ? linkedIds.length : 0,
          summaryNote,
          permittedCheckins
        };
      });

      const timeline = updateRows
        .filter((u) => Number(u.circle_id) === cid)
        .slice(0, 25)
        .map((u) => ({
          id: Number(u.id),
          userId: Number(u.user_id),
          authorName: u.author_name,
          targetUserId: u.target_user_id ? Number(u.target_user_id) : null,
          targetName: u.target_name || null,
          type: u.update_type,
          content: u.content,
          createdAt: u.created_at
        }));

      const latestUpdate = timeline[0];
      const recentSummary = latestUpdate
        ? `${latestUpdate.authorName}: ${latestUpdate.content}`
        : `${members.length} ${members.length === 1 ? 'member' : 'members'} participating`;

      const pendingSentInvitations =
        c.viewer_role === 'CREATOR'
          ? sentInviteRows
              .filter((inv) => Number(inv.circle_id) === cid)
              .map((inv) => ({
                id: Number(inv.id),
                email: inv.invitee_email,
                createdAt: inv.created_at
              }))
          : [];

      return {
        id: cid,
        name: c.name,
        objective: c.objective,
        purpose: c.purpose || c.objective,
        inviteCode: c.viewer_role === 'CREATOR' ? c.invite_code : null,
        challengeTitle: c.challenge_title,
        challengeRules: c.challenge_rules,
        challengeStartDate: normalizeIsoDate(c.challenge_start_date),
        challengeEndDate: normalizeIsoDate(c.challenge_end_date),
        milestones: parseJsonArray(c.milestones_json),
        viewerRole: c.viewer_role,
        status: 'Participating',
        memberCount: members.length,
        recentSummary,
        viewerPrivacy: {
          shareRoutineStatus: Boolean(c.share_routine_status),
          shareGoalTitle: Boolean(c.share_goal_title),
          linkedRoutineIds: parseJsonArray(c.linked_routine_ids).map(Number)
        },
        sharedProgressSummary: {
          sharingMembersCount,
          sharedCheckinsCount,
          qualifyingCheckinsCount
        },
        members,
        pendingSentInvitations,
        timeline
      };
    });

    return {
      circles,
      pendingInvitations: pendingInviteRows.map((inv) => ({
        id: Number(inv.id),
        circleId: Number(inv.circle_id),
        circleName: inv.circle_name,
        circleObjective: inv.circle_objective,
        inviterName: inv.inviter_name,
        memberCount: pendingMemberCounts.get(Number(inv.circle_id)) || 1,
        createdAt: inv.created_at
      })),
      partner: partnerCard,
      userRoutines: viewerRoutineRows.map((r) => ({
        id: Number(r.id),
        goalId: Number(r.goal_id),
        name: r.name,
        goalTitle: r.goal_title,
        weeklyTarget: Number(r.weekly_target),
        status: r.status
      }))
    };
  }

  async function createCircle({ userId, data }) {
    return db.withTransaction(async (tx) => {
      const userRows = await tx.query(
        `SELECT id, full_name FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      if (userRows.length === 0) {
        throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
      }

      const inviteCode = generateInviteCode();
      const circleResult = await tx.query(
        `INSERT INTO circles
          (creator_id, name, objective, purpose, invite_code, challenge_title, challenge_rules, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
        [
          userId,
          data.name,
          data.objective,
          data.purpose ?? data.objective,
          inviteCode,
          data.challengeTitle ?? null,
          data.challengeRules ?? null
        ]
      );

      const circleId = circleResult.insertId;

      // Privacy default: shareRoutineStatus = false, shareGoalTitle = false, linkedRoutineIds = []
      await tx.query(
        `INSERT INTO circle_memberships
          (circle_id, user_id, role, status, share_routine_status, share_goal_title, linked_routine_ids)
         VALUES (?, ?, 'CREATOR', 'Active', FALSE, FALSE, ?)`,
        [circleId, userId, JSON.stringify([])]
      );

      await tx.query(
        `INSERT INTO circle_updates (circle_id, user_id, target_user_id, update_type, content)
         VALUES (?, ?, NULL, 'system', ?)`,
        [circleId, userId, `Created circle "${data.name}".`]
      );

      return {
        id: Number(circleId),
        name: data.name,
        objective: data.objective,
        inviteCode
      };
    });
  }

  async function inviteMember({ userId, userEmail, circleId, email }) {
    if (email.toLowerCase() === userEmail.toLowerCase()) {
      throw new AppError(400, 'You are already a member of this circle.', 'VALIDATION_ERROR');
    }

    return db.withTransaction(async (tx) => {
      const membership = await requireActiveMembership(tx, { circleId, userId });
      requireCreatorRole(membership);

      const targetUsers = await tx.query(
        `SELECT id, email FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`,
        [email]
      );
      const targetUser = targetUsers[0] || null;

      if (targetUser) {
        const existingMember = await tx.query(
          `SELECT id, status FROM circle_memberships
           WHERE circle_id = ? AND user_id = ? LIMIT 1`,
          [circleId, targetUser.id]
        );
        if (existingMember.length > 0 && existingMember[0].status === 'Active') {
          throw new AppError(409, 'This user is already a member of the circle.', 'ALREADY_MEMBER');
        }
      }

      const existingInv = await tx.query(
        `SELECT id FROM circle_invitations
         WHERE circle_id = ? AND LOWER(invitee_email) = LOWER(?) AND status = 'Pending'
         LIMIT 1`,
        [circleId, email]
      );
      if (existingInv.length > 0) {
        throw new AppError(409, 'A pending invitation has already been sent to this email.', 'DUPLICATE_INVITATION');
      }

      const ins = await tx.query(
        `INSERT INTO circle_invitations
          (circle_id, inviter_id, invitee_email, invitee_user_id, status)
         VALUES (?, ?, ?, ?, 'Pending')`,
        [circleId, userId, email, targetUser ? targetUser.id : null]
      );

      return {
        invitation: {
          id: Number(ins.insertId),
          circleId,
          email,
          status: 'Pending'
        },
        message: `Invitation sent to ${email}.`
      };
    });
  }

  async function cancelInvitation({ userId, circleId, invitationId }) {
    return db.withTransaction(async (tx) => {
      const membership = await requireActiveMembership(tx, { circleId, userId });
      requireCreatorRole(membership);

      const rows = await tx.query(
        `SELECT id, status FROM circle_invitations
         WHERE id = ? AND circle_id = ? LIMIT 1`,
        [invitationId, circleId]
      );
      if (rows.length === 0 || rows[0].status !== 'Pending') {
        throw new AppError(404, 'Pending invitation not found.', 'INVITATION_NOT_FOUND');
      }

      await tx.query(
        `UPDATE circle_invitations SET status = 'Cancelled', responded_at = UTC_TIMESTAMP()
         WHERE id = ? AND circle_id = ?`,
        [invitationId, circleId]
      );

      return { ok: true, message: 'Invitation cancelled.' };
    });
  }

  async function respondToInvitation({ userId, userEmail, invitationId, decision }) {
    return db.withTransaction(async (tx) => {
      const invRows = await tx.query(
        `SELECT ci.*, c.name AS circle_name, c.status AS circle_status
         FROM circle_invitations ci
         INNER JOIN circles c ON c.id = ci.circle_id
         WHERE ci.id = ? LIMIT 1 FOR UPDATE`,
        [invitationId]
      );
      if (invRows.length === 0) {
        throw new AppError(404, 'Invitation not found.', 'INVITATION_NOT_FOUND');
      }

      const inv = invRows[0];
      const matchesUser =
        (inv.invitee_user_id && Number(inv.invitee_user_id) === userId) ||
        inv.invitee_email.toLowerCase() === userEmail.toLowerCase();
      if (!matchesUser) {
        throw new AppError(404, 'Invitation not found.', 'INVITATION_NOT_FOUND');
      }
      if (inv.status !== 'Pending' || inv.circle_status !== 'Active') {
        throw new AppError(409, 'This invitation is no longer active.', 'INVITATION_INACTIVE');
      }

      if (decision === 'decline') {
        await tx.query(
          `UPDATE circle_invitations
           SET status = 'Declined', invitee_user_id = ?, responded_at = UTC_TIMESTAMP()
           WHERE id = ?`,
          [userId, invitationId]
        );
        return { accepted: false, circleId: Number(inv.circle_id), message: 'Invitation declined.' };
      }

      const existingMem = await tx.query(
        `SELECT id, status FROM circle_memberships WHERE circle_id = ? AND user_id = ? LIMIT 1`,
        [inv.circle_id, userId]
      );

      if (existingMem.length > 0) {
        await tx.query(
          `UPDATE circle_memberships
           SET status = 'Active', role = 'MEMBER', share_routine_status = FALSE, share_goal_title = FALSE, linked_routine_ids = ?, left_at = NULL
           WHERE id = ?`,
          [JSON.stringify([]), existingMem[0].id]
        );
      } else {
        await tx.query(
          `INSERT INTO circle_memberships
            (circle_id, user_id, role, status, share_routine_status, share_goal_title, linked_routine_ids)
           VALUES (?, ?, 'MEMBER', 'Active', FALSE, FALSE, ?)`,
          [inv.circle_id, userId, JSON.stringify([])]
        );
      }

      await tx.query(
        `UPDATE circle_invitations
         SET status = 'Accepted', invitee_user_id = ?, responded_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [userId, invitationId]
      );

      const userRows = await tx.query(`SELECT full_name FROM users WHERE id = ? LIMIT 1`, [userId]);
      await tx.query(
        `INSERT INTO circle_updates (circle_id, user_id, target_user_id, update_type, content)
         VALUES (?, ?, NULL, 'system', ?)`,
        [inv.circle_id, userId, `${userRows[0]?.full_name || 'A member'} joined the circle.`]
      );

      return {
        accepted: true,
        circleId: Number(inv.circle_id),
        message: `Joined "${inv.circle_name}".`
      };
    });
  }

  async function joinByCode({ userId, userEmail, inviteCode }) {
    return db.withTransaction(async (tx) => {
      const circleRows = await tx.query(
        `SELECT id, name FROM circles WHERE invite_code = ? AND status = 'Active' LIMIT 1`,
        [inviteCode]
      );
      if (circleRows.length === 0) {
        throw new AppError(404, 'No active circle found with that invitation code.', 'INVALID_INVITE_CODE');
      }
      const circle = circleRows[0];

      const existingMem = await tx.query(
        `SELECT id, status FROM circle_memberships WHERE circle_id = ? AND user_id = ? LIMIT 1`,
        [circle.id, userId]
      );
      if (existingMem.length > 0 && existingMem[0].status === 'Active') {
        throw new AppError(409, 'You are already a member of this circle.', 'ALREADY_MEMBER');
      }

      if (existingMem.length > 0) {
        await tx.query(
          `UPDATE circle_memberships
           SET status = 'Active', role = 'MEMBER', share_routine_status = FALSE, share_goal_title = FALSE, linked_routine_ids = ?, left_at = NULL
           WHERE id = ?`,
          [JSON.stringify([]), existingMem[0].id]
        );
      } else {
        await tx.query(
          `INSERT INTO circle_memberships
            (circle_id, user_id, role, status, share_routine_status, share_goal_title, linked_routine_ids)
           VALUES (?, ?, 'MEMBER', 'Active', FALSE, FALSE, ?)`,
          [circle.id, userId, JSON.stringify([])]
        );
      }

      await tx.query(
        `UPDATE circle_invitations
         SET status = 'Accepted', invitee_user_id = ?, responded_at = UTC_TIMESTAMP()
         WHERE circle_id = ? AND status = 'Pending' AND (invitee_user_id = ? OR LOWER(invitee_email) = LOWER(?))`,
        [userId, circle.id, userId, userEmail]
      );

      const userRows = await tx.query(`SELECT full_name FROM users WHERE id = ? LIMIT 1`, [userId]);
      await tx.query(
        `INSERT INTO circle_updates (circle_id, user_id, target_user_id, update_type, content)
         VALUES (?, ?, NULL, 'system', ?)`,
        [circle.id, userId, `${userRows[0]?.full_name || 'A member'} joined with an invitation code.`]
      );

      return {
        circleId: Number(circle.id),
        message: `Joined "${circle.name}".`
      };
    });
  }

  async function updatePrivacy({ userId, circleId, data }) {
    return db.withTransaction(async (tx) => {
      await requireActiveMembership(tx, { circleId, userId });

      const uniqueRoutineIds = Array.from(new Set(data.linkedRoutineIds.map(Number)));
      if (uniqueRoutineIds.length > 0) {
        const ownedRows = await tx.query(
          `SELECT id FROM routines WHERE user_id = ? AND status != 'Archived'`,
          [userId]
        );
        const ownedSet = new Set(ownedRows.map((r) => Number(r.id)));
        const invalid = uniqueRoutineIds.filter((id) => !ownedSet.has(id));
        if (invalid.length > 0) {
          throw new AppError(
            403,
            'You can only link your own active routines to a circle.',
            'FORBIDDEN'
          );
        }
      }

      await tx.query(
        `UPDATE circle_memberships
         SET share_routine_status = ?, share_goal_title = ?, linked_routine_ids = ?
         WHERE circle_id = ? AND user_id = ? AND status = 'Active'`,
        [
          data.shareRoutineStatus ? 1 : 0,
          data.shareGoalTitle ? 1 : 0,
          JSON.stringify(uniqueRoutineIds),
          circleId,
          userId
        ]
      );

      return {
        privacy: {
          shareRoutineStatus: data.shareRoutineStatus,
          shareGoalTitle: data.shareGoalTitle,
          linkedRoutineIds: uniqueRoutineIds
        },
        message: 'Sharing preferences updated.'
      };
    });
  }

  async function shareUpdate({ userId, circleId, content }) {
    return db.withTransaction(async (tx) => {
      await requireActiveMembership(tx, { circleId, userId });
      const ins = await tx.query(
        `INSERT INTO circle_updates (circle_id, user_id, target_user_id, update_type, content)
         VALUES (?, ?, NULL, 'status_share', ?)`,
        [circleId, userId, content]
      );
      return {
        updateId: Number(ins.insertId),
        message: 'Update shared with the circle.'
      };
    });
  }

  async function sendInteraction({ userId, circleId, type, targetUserId }) {
    if (targetUserId === userId) {
      throw new AppError(400, 'Select another member to encourage or nudge.', 'VALIDATION_ERROR');
    }

    return db.withTransaction(async (tx) => {
      await requireActiveMembership(tx, { circleId, userId });
      await requireActiveMembership(tx, { circleId, userId: targetUserId });

      const targetRows = await tx.query(
        `SELECT full_name FROM users WHERE id = ? LIMIT 1`,
        [targetUserId]
      );
      const targetName = targetRows[0]?.full_name || 'member';
      const content =
        type === 'encouragement'
          ? `Sent encouragement to ${targetName}.`
          : `Requested an accountability check-in from ${targetName}.`;

      await tx.query(
        `INSERT INTO circle_updates (circle_id, user_id, target_user_id, update_type, content)
         VALUES (?, ?, ?, ?, ?)`,
        [circleId, userId, targetUserId, type, content]
      );

      return {
        message:
          type === 'encouragement'
            ? `Encouragement sent to ${targetName}.`
            : `Update request sent to ${targetName}.`
      };
    });
  }

  async function setPartner({ userId, circleId, partnerUserId }) {
    if (partnerUserId === userId) {
      throw new AppError(400, 'Choose another circle member as your partner.', 'VALIDATION_ERROR');
    }

    return db.withTransaction(async (tx) => {
      await requireActiveMembership(tx, { circleId, userId });
      await requireActiveMembership(tx, { circleId, userId: partnerUserId });

      const existing = await tx.query(
        `SELECT user_id FROM accountability_partners WHERE user_id = ? LIMIT 1`,
        [userId]
      );
      if (existing.length > 0) {
        await tx.query(
          `UPDATE accountability_partners
           SET partner_user_id = ?, circle_id = ?
           WHERE user_id = ?`,
          [partnerUserId, circleId, userId]
        );
      } else {
        await tx.query(
          `INSERT INTO accountability_partners (user_id, partner_user_id, circle_id)
           VALUES (?, ?, ?)`,
          [userId, partnerUserId, circleId]
        );
      }

      const partnerRows = await tx.query(
        `SELECT full_name FROM users WHERE id = ? LIMIT 1`,
        [partnerUserId]
      );
      return {
        message: `${partnerRows[0]?.full_name || 'Member'} set as accountability partner.`
      };
    });
  }

  async function removePartner({ userId }) {
    await db.query(`DELETE FROM accountability_partners WHERE user_id = ?`, [userId]);
    return { message: 'Accountability partner removed.' };
  }

  async function removeMember({ userId, circleId, targetUserId }) {
    if (targetUserId === userId) {
      throw new AppError(400, 'Use Leave circle to exit a circle yourself.', 'VALIDATION_ERROR');
    }

    return db.withTransaction(async (tx) => {
      const viewerMembership = await requireActiveMembership(tx, { circleId, userId });
      requireCreatorRole(viewerMembership);

      await requireActiveMembership(tx, { circleId, userId: targetUserId });

      await tx.query(
        `UPDATE circle_memberships
         SET status = 'Removed', share_routine_status = FALSE, share_goal_title = FALSE, linked_routine_ids = ?, left_at = UTC_TIMESTAMP()
         WHERE circle_id = ? AND user_id = ?`,
        [JSON.stringify([]), circleId, targetUserId]
      );

      await tx.query(
        `DELETE FROM accountability_partners
         WHERE circle_id = ? AND (user_id = ? OR partner_user_id = ?)`,
        [circleId, targetUserId, targetUserId]
      );

      const targetRows = await tx.query(`SELECT full_name FROM users WHERE id = ? LIMIT 1`, [targetUserId]);
      await tx.query(
        `INSERT INTO circle_updates (circle_id, user_id, target_user_id, update_type, content)
         VALUES (?, ?, ?, 'system', ?)`,
        [circleId, userId, targetUserId, `Removed ${targetRows[0]?.full_name || 'member'} from the circle.`]
      );

      return { message: 'Member removed from the circle.' };
    });
  }

  async function leaveCircle({ userId, circleId }) {
    return db.withTransaction(async (tx) => {
      const membership = await requireActiveMembership(tx, { circleId, userId });

      await tx.query(
        `UPDATE circle_memberships
         SET status = 'Left', share_routine_status = FALSE, share_goal_title = FALSE, linked_routine_ids = ?, left_at = UTC_TIMESTAMP()
         WHERE circle_id = ? AND user_id = ?`,
        [JSON.stringify([]), circleId, userId]
      );

      await tx.query(
        `DELETE FROM accountability_partners
         WHERE circle_id = ? AND (user_id = ? OR partner_user_id = ?)`,
        [circleId, userId, userId]
      );

      if (membership.role === 'CREATOR') {
        const remaining = await tx.query(
          `SELECT id, user_id FROM circle_memberships
           WHERE circle_id = ? AND status = 'Active'
           ORDER BY joined_at ASC, id ASC
           LIMIT 1`,
          [circleId]
        );
        if (remaining.length > 0) {
          await tx.query(
            `UPDATE circle_memberships SET role = 'CREATOR' WHERE id = ?`,
            [remaining[0].id]
          );
          await tx.query(
            `UPDATE circles SET creator_id = ? WHERE id = ?`,
            [remaining[0].user_id, circleId]
          );
        } else {
          await tx.query(
            `UPDATE circles SET status = 'Archived' WHERE id = ?`,
            [circleId]
          );
        }
      }

      const userRows = await tx.query(`SELECT full_name FROM users WHERE id = ? LIMIT 1`, [userId]);
      await tx.query(
        `INSERT INTO circle_updates (circle_id, user_id, target_user_id, update_type, content)
         VALUES (?, ?, NULL, 'system', ?)`,
        [circleId, userId, `${userRows[0]?.full_name || 'A member'} left the circle.`]
      );

      return { ok: true, message: `You left "${membership.circle_name}".` };
    });
  }

  async function reportCircle({ userId, circleId, data }) {
    return db.withTransaction(async (tx) => {
      await requireActiveMembership(tx, { circleId, userId });

      if (data.reportedUserId) {
        const targetRows = await tx.query(
          `SELECT id FROM circle_memberships WHERE circle_id = ? AND user_id = ? LIMIT 1`,
          [circleId, data.reportedUserId]
        );
        if (targetRows.length === 0) {
          throw new AppError(404, 'Reported member not found in this circle.', 'MEMBER_NOT_FOUND');
        }
      }

      const ins = await tx.query(
        `INSERT INTO circle_reports (circle_id, reporter_id, reported_user_id, reason, details, status)
         VALUES (?, ?, ?, ?, ?, 'Pending')`,
        [circleId, userId, data.reportedUserId ?? null, data.reason, data.details ?? null]
      );

      return {
        reportId: Number(ins.insertId),
        message: 'Report submitted for moderation review.'
      };
    });
  }

  return {
    listWorkspace,
    createCircle,
    inviteMember,
    cancelInvitation,
    respondToInvitation,
    joinByCode,
    updatePrivacy,
    shareUpdate,
    sendInteraction,
    setPartner,
    removePartner,
    removeMember,
    leaveCircle,
    reportCircle
  };
}
