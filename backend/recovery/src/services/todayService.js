import { AppError } from '../utils/AppError.js';
import {
  addDaysIso,
  buildRescheduleSlots,
  diffDaysIso,
  formatMonthDay,
  formatShortDate,
  getMondayOfWeek,
  getWeekdayShort,
  getZonedDateAndMinutes,
  parseTimeMinutes,
  toIsoDate
} from '../utils/dateUtils.js';

import {
  computeStreaks,
  isQualifyingCompletion,
  normalizeIsoDate,
  rolloverPastUnloggedOccurrences,
  routineAllowsMinimum
} from './accountabilityAnalytics.js';

const ENGAGED_STATUSES = new Set([
  'Completed',
  'Minimum completed',
  'Partially completed',
  'Rescheduled',
  'Skipped'
]);

function parseScheduledDays(raw) {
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

function sanitizeOccurrence(row, currentMinutes) {
  const scheduledDate = normalizeIsoDate(row.scheduled_date);
  let status = row.status;
  if (status === 'Pending' || status === 'Upcoming') {
    const timeMin = parseTimeMinutes(row.scheduled_time);
    status = timeMin !== null && timeMin > currentMinutes ? 'Upcoming' : 'Pending';
  }

  return {
    id: Number(row.id),
    routineId: Number(row.routine_id),
    goalId: Number(row.goal_id),
    routineName: row.routine_name,
    goalTitle: row.goal_title,
    scheduledDate,
    scheduledTime: row.scheduled_time,
    expectedMinutes: Number(row.expected_minutes),
    minimumEffort: row.minimum_effort,
    status,
    actualMinutes: row.actual_minutes !== null && row.actual_minutes !== undefined ? Number(row.actual_minutes) : null,
    actualDetail: row.actual_detail ?? null,
    skipReason: row.skip_reason ?? null,
    rescheduledToDate: normalizeIsoDate(row.rescheduled_to_date),
    rescheduledToTime: row.rescheduled_to_time ?? null,
    rescheduleCount: Number(row.reschedule_count ?? 0),
    parentOccurrenceId: row.parent_occurrence_id ? Number(row.parent_occurrence_id) : null,
    minimumAllowed: routineAllowsMinimum({
      minimum_effort: row.minimum_effort,
      allow_minimum: row.allow_minimum
    })
  };
}

function computeSummaryCounts(commitments) {
  let completed = 0;
  let minimumCompleted = 0;
  let partiallyCompleted = 0;
  let pending = 0;
  let upcoming = 0;
  let rescheduled = 0;
  let skipped = 0;
  let missed = 0;

  for (const item of commitments) {
    if (item.status === 'Completed') completed += 1;
    else if (item.status === 'Minimum completed') minimumCompleted += 1;
    else if (item.status === 'Partially completed') partiallyCompleted += 1;
    else if (item.status === 'Pending') pending += 1;
    else if (item.status === 'Upcoming') upcoming += 1;
    else if (item.status === 'Rescheduled') rescheduled += 1;
    else if (item.status === 'Skipped') skipped += 1;
    else if (item.status === 'Missed') missed += 1;
  }

  return {
    total: commitments.length,
    completed,
    minimumCompleted,
    completedTotal: completed + minimumCompleted,
    pending,
    upcoming,
    remaining: pending + upcoming,
    partiallyCompleted,
    rescheduled,
    skipped,
    missed,
    unresolved: missed
  };
}

function buildWeekOverview({ weekStartIso, todayIso, activeRoutines, weekOccurrences, routinesById = new Map() }) {
  const byDate = new Map();
  for (const occ of weekOccurrences) {
    const date = normalizeIsoDate(occ.scheduled_date);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(occ);
  }

  const days = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDaysIso(weekStartIso, i);
    const dayShort = getWeekdayShort(date);
    const isToday = date === todayIso;
    const dayOccs = byDate.get(date) || [];

    const hasFixedRoutine = activeRoutines.some(
      (r) => r.scheduleType === 'fixed' && r.scheduledDays.includes(dayShort)
    );
    const isScheduledDay = dayOccs.length > 0 || hasFixedRoutine;

    let state = 'rest';
    if (!isScheduledDay) {
      state = isToday ? 'today' : 'rest';
    } else if (dayOccs.some((o) => o.status === 'Missed')) {
      state = 'missed';
    } else if (
      dayOccs.length > 0 &&
      dayOccs.every((o) => isQualifyingCompletion(o, routinesById.get(Number(o.routine_id)) || null))
    ) {
      state = 'completed';
    } else if (
      dayOccs.some((o) => o.status === 'Rescheduled') &&
      !dayOccs.some((o) => o.status === 'Pending' || o.status === 'Upcoming')
    ) {
      state = 'rescheduled';
    } else if (
      dayOccs.some(
        (o) =>
          isQualifyingCompletion(o, routinesById.get(Number(o.routine_id)) || null) ||
          o.status === 'Partially completed'
      )
    ) {
      state = 'partial';
    } else if (isToday) {
      state = 'today';
    } else {
      state = 'scheduled';
    }

    days.push({
      date,
      dayShort,
      isToday,
      state
    });
  }

  return {
    rangeLabel: `${formatMonthDay(weekStartIso)} – ${formatMonthDay(addDaysIso(weekStartIso, 6))}`,
    days
  };
}

function computeInterventions({ todayCommitments, recentRows, activeRoutines, routinesById = new Map() }) {
  const interventions = [];

  const missedToday = todayCommitments.find((c) => c.status === 'Missed');
  if (missedToday) {
    interventions.push({
      type: 'missed_earlier',
      occurrenceId: missedToday.id,
      title: `Missed earlier: ${missedToday.routineName}`,
      description: `You can still log the ${missedToday.minimumEffort} minimum or move it to an open slot.`,
      minimumEffort: missedToday.minimumEffort
    });
  }

  // Detect repeatedly postponed routines in recent 14 days
  const postponeCounts = new Map();
  const routineNames = new Map(activeRoutines.map((r) => [r.id, r]));
  for (const row of recentRows) {
    if (row.status === 'Rescheduled' || Number(row.reschedule_count || 0) >= 2) {
      const rid = Number(row.routine_id);
      postponeCounts.set(rid, (postponeCounts.get(rid) || 0) + 1);
    }
  }
  for (const [rid, count] of postponeCounts.entries()) {
    if (count >= 2) {
      const r = routineNames.get(rid);
      if (r) {
        interventions.push({
          type: 'repeatedly_postponed',
          routineId: rid,
          title: 'Repeatedly postponed',
          description: `${r.name} was rescheduled ${count} times recently at ${r.preferredTime}. Adjusting its time slot may fit better.`
        });
        break;
      }
    }
  }

  // Detect consistent follow-through
  const statsByRoutine = new Map();
  for (const row of recentRows) {
    if (row.status === 'Pending' || row.status === 'Upcoming' || row.status === 'Rescheduled') {
      continue;
    }
    const rid = Number(row.routine_id);
    if (!statsByRoutine.has(rid)) statsByRoutine.set(rid, { ok: 0, total: 0 });
    const entry = statsByRoutine.get(rid);
    entry.total += 1;
    if (isQualifyingCompletion(row, routinesById.get(rid) || null)) entry.ok += 1;
  }

  for (const [rid, st] of statsByRoutine.entries()) {
    if (st.total >= 3 && st.ok / st.total >= 0.8) {
      const r = routineNames.get(rid);
      if (r) {
        interventions.push({
          type: 'consistent_follow_through',
          routineId: rid,
          title: 'Consistent follow-through',
          description: `${r.name} is at ${st.ok} of ${st.total} scheduled days. Keep the ${r.expectedMinutes} min slot steady.`
        });
        break;
      }
    }
  }

  return interventions;
}

function computeRecovery({ todayIso, lastRecoveryAckDate, recentRows, routines }) {
  if (routines.length === 0) {
    return { recommended: false, daysAway: 0, routines: [] };
  }

  let latestEngagedDate = null;
  const missedDates = new Set();
  for (const row of recentRows) {
    const date = normalizeIsoDate(row.scheduled_date);
    if (!date || date >= todayIso) continue;
    if (ENGAGED_STATUSES.has(row.status)) {
      if (!latestEngagedDate || date > latestEngagedDate) latestEngagedDate = date;
    }
    if (row.status === 'Missed') {
      missedDates.add(date);
    }
  }

  let daysAway = 0;
  if (latestEngagedDate) {
    const delta = diffDaysIso(latestEngagedDate, todayIso);
    if (delta >= 2 && missedDates.size >= 2) {
      daysAway = delta;
    } else if (delta >= 3) {
      daysAway = delta;
    }
  } else if (missedDates.size >= 2) {
    daysAway = missedDates.size;
  }

  const ackedToday = lastRecoveryAckDate === todayIso;
  const recommended = daysAway >= 2 && !ackedToday;

  const recoveryRoutines = routines
    .filter((r) => r.status !== 'Archived' && r.goalStatus === 'Active')
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      goalId: r.goalId,
      name: r.name,
      goalTitle: r.goalTitle,
      preferredTime: r.preferredTime,
      expectedMinutes: r.expectedMinutes,
      minimumEffort: r.minimumEffort,
      frequencyLabel:
        r.scheduleType === 'fixed'
          ? `${r.scheduledDays.length}x per week`
          : `${r.weeklyTarget}x per week (flexible)`,
      status: r.status
    }));

  return {
    recommended,
    daysAway,
    routines: recoveryRoutines
  };
}

export function createTodayService({ db, nowProvider = () => new Date() }) {
  async function getDashboard({ userId }) {
    const now = nowProvider();

    return db.withTransaction(async (tx) => {
      const userRows = await tx.query(
        `SELECT id, full_name, email, last_recovery_ack_date, timezone
         FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      if (userRows.length === 0) {
        throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
      }
      const userRow = userRows[0];
      const zoned = getZonedDateAndMinutes(now, userRow.timezone || 'UTC');
      const todayIso = zoned.isoDate;
      const todayShort = getWeekdayShort(todayIso);
      const currentMinutes = zoned.minutes;
      const weekStartIso = getMondayOfWeek(todayIso);
      const weekEndIso = addDaysIso(weekStartIso, 6);
      const lookbackIso = addDaysIso(todayIso, -30);

      // 1. Roll over past unlogged scheduled commitments to 'Missed'
      await rolloverPastUnloggedOccurrences(tx, userId, todayIso);

      // 2. Load user's routines with goal metadata
      const routineRows = await tx.query(
        `SELECT r.*, g.title AS goal_title, g.status AS goal_status
         FROM routines r
         INNER JOIN goals g ON g.id = r.goal_id
         WHERE r.user_id = ?
         ORDER BY r.created_at ASC, r.id ASC`,
        [userId]
      );

      const allRoutines = routineRows.map((r) => ({
        id: Number(r.id),
        goalId: Number(r.goal_id),
        goalTitle: r.goal_title,
        goalStatus: r.goal_status,
        name: r.name,
        scheduleType: r.schedule_type,
        scheduledDays: parseScheduledDays(r.scheduled_days),
        weeklyTarget: Number(r.weekly_target),
        preferredTime: r.preferred_time,
        expectedMinutes: Number(r.expected_minutes),
        minimumEffort: r.minimum_effort,
        status: r.status
      }));

      const activeRoutines = allRoutines.filter(
        (r) => r.status === 'Active' && r.goalStatus === 'Active'
      );

      // 3. Load current week occurrences & ensure today's occurrences for active routines
      const existingTodayRows = await tx.query(
        `SELECT routine_id FROM activity_occurrences
         WHERE user_id = ? AND scheduled_date = ?`,
        [userId, todayIso]
      );
      const todayRoutineIds = new Set(existingTodayRows.map((r) => Number(r.routine_id)));

      const existingWeekRows = await tx.query(
        `SELECT routine_id, status FROM activity_occurrences
         WHERE user_id = ? AND scheduled_date BETWEEN ? AND ?`,
        [userId, weekStartIso, weekEndIso]
      );

      for (const routine of activeRoutines) {
        if (todayRoutineIds.has(routine.id)) continue;

        let shouldScheduleToday = false;
        if (routine.scheduleType === 'fixed') {
          shouldScheduleToday = routine.scheduledDays.includes(todayShort);
        } else {
          const weekDoneOrPlanned = existingWeekRows.filter(
            (w) => Number(w.routine_id) === routine.id && w.status !== 'Rescheduled' && w.status !== 'Missed'
          ).length;
          shouldScheduleToday = weekDoneOrPlanned < routine.weeklyTarget;
        }

        if (shouldScheduleToday) {
          const timeMin = parseTimeMinutes(routine.preferredTime);
          const initialStatus = timeMin !== null && timeMin > currentMinutes ? 'Upcoming' : 'Pending';
          await tx.query(
            `INSERT INTO activity_occurrences
              (routine_id, goal_id, user_id, scheduled_date, scheduled_time, expected_minutes, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              routine.id,
              routine.goalId,
              userId,
              todayIso,
              routine.preferredTime,
              routine.expectedMinutes,
              initialStatus
            ]
          );
        }
      }

      // 4. Query today's commitments (joined with routine & goal)
      const todayOccRows = await tx.query(
        `SELECT ao.*, r.name AS routine_name, r.minimum_effort, r.allow_minimum, g.title AS goal_title
         FROM activity_occurrences ao
         INNER JOIN routines r ON r.id = ao.routine_id
         INNER JOIN goals g ON g.id = ao.goal_id
         WHERE ao.user_id = ? AND ao.scheduled_date = ?
         ORDER BY ao.id ASC`,
        [userId, todayIso]
      );

      const commitments = todayOccRows.map((row) => sanitizeOccurrence(row, currentMinutes));
      const summary = computeSummaryCounts(commitments);

      // 5. Query recent 30 days occurrences for streaks, week strip, interventions & recovery
      const recentOccRows = await tx.query(
        `SELECT id, routine_id, goal_id, scheduled_date, status, reschedule_count
         FROM activity_occurrences
         WHERE user_id = ? AND scheduled_date >= ?
         ORDER BY scheduled_date ASC, id ASC`,
        [userId, lookbackIso]
      );

      const weekOccurrences = recentOccRows.filter((r) => {
        const d = normalizeIsoDate(r.scheduled_date);
        return d >= weekStartIso && d <= weekEndIso;
      });

      const routinesById = new Map(routineRows.map((r) => [Number(r.id), r]));
      const streaksRaw = computeStreaks(recentOccRows, todayIso, routinesById);
      const streaks = { current: streaksRaw.current, best: streaksRaw.best };
      const weekOverview = buildWeekOverview({
        weekStartIso,
        todayIso,
        activeRoutines,
        weekOccurrences,
        routinesById
      });
      const interventions = computeInterventions({
        todayCommitments: commitments,
        recentRows: recentOccRows,
        activeRoutines,
        routinesById
      });
      const recovery = computeRecovery({
        todayIso,
        lastRecoveryAckDate: normalizeIsoDate(userRow.last_recovery_ack_date),
        recentRows: recentOccRows,
        routines: allRoutines
      });

      return {
        date: todayIso,
        currentHourUtc: zoned.hour,
        userTimezone: userRow.timezone || 'UTC',
        commitments,
        summary,
        streaks,
        weekOverview,
        interventions,
        recovery,
        rescheduleSlots: buildRescheduleSlots(todayIso)
      };
    });
  }

  async function checkIn({ userId, occurrenceId, payload }) {
    const now = nowProvider();

    return db.withTransaction(async (tx) => {
      const userRows = await tx.query(
        `SELECT id, full_name, email, last_recovery_ack_date, timezone
         FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      const zoned = getZonedDateAndMinutes(now, userRows[0]?.timezone || 'UTC');
      const todayIso = zoned.isoDate;
      const currentMinutes = zoned.minutes;
      const rows = await tx.query(
        `SELECT ao.*, r.name AS routine_name, r.minimum_effort, r.allow_minimum, g.title AS goal_title
         FROM activity_occurrences ao
         INNER JOIN routines r ON r.id = ao.routine_id
         INNER JOIN goals g ON g.id = ao.goal_id
         WHERE ao.id = ? AND ao.user_id = ?
         LIMIT 1
         FOR UPDATE`,
        [occurrenceId, userId]
      );

      if (rows.length === 0) {
        throw new AppError(404, 'Commitment not found.', 'OCCURRENCE_NOT_FOUND');
      }

      const occ = rows[0];
      if (occ.status === 'Rescheduled') {
        throw new AppError(
          409,
          'This occurrence has already been rescheduled. Update the newly scheduled commitment instead.',
          'ALREADY_RESCHEDULED'
        );
      }

      const actionToStatus = {
        complete: 'Completed',
        minimum: 'Minimum completed',
        partial: 'Partially completed',
        reschedule: 'Rescheduled',
        skip: 'Skipped'
      };
      const targetStatus = actionToStatus[payload.action];

      // Prevent duplicate identical check-ins
      if (occ.status === targetStatus) {
        if (
          payload.action === 'complete' ||
          payload.action === 'minimum' ||
          (payload.action === 'partial' && (occ.actual_detail || '') === `Logged: ${payload.partialDetail.trim()}`) ||
          (payload.action === 'skip' && (occ.skip_reason || '') === (payload.skipReason?.trim() || ''))
        ) {
          throw new AppError(
            409,
            `This commitment has already been marked as ${targetStatus}.`,
            'DUPLICATE_CHECKIN'
          );
        }
      }

      if (payload.action === 'reschedule') {
        if (payload.rescheduleDate < todayIso) {
          throw new AppError(
            400,
            'Cannot reschedule a commitment to a past date.',
            'VALIDATION_ERROR',
            { rescheduleDate: 'Choose today or a future date.' }
          );
        }

        const originalDate = normalizeIsoDate(occ.scheduled_date);
        const targetLabel = `${formatShortDate(payload.rescheduleDate)} · ${payload.rescheduleTime}`;
        const detail = `Moved to ${targetLabel} (from ${formatShortDate(originalDate)} · ${occ.scheduled_time})`;
        const nextCount = Number(occ.reschedule_count || 0) + 1;

        await tx.query(
          `UPDATE activity_occurrences
           SET status = 'Rescheduled',
               rescheduled_to_date = ?,
               rescheduled_to_time = ?,
               reschedule_count = ?,
               actual_detail = ?,
               checked_in_at = UTC_TIMESTAMP()
           WHERE id = ? AND user_id = ?`,
          [payload.rescheduleDate, payload.rescheduleTime, nextCount, detail, occ.id, userId]
        );

        const targetTimeMin = parseTimeMinutes(payload.rescheduleTime);
        const childStatus =
          payload.rescheduleDate === todayIso &&
          (targetTimeMin === null || targetTimeMin <= currentMinutes)
            ? 'Pending'
            : 'Upcoming';

        await tx.query(
          `INSERT INTO activity_occurrences
            (routine_id, goal_id, user_id, scheduled_date, scheduled_time, expected_minutes, status, actual_detail, reschedule_count, parent_occurrence_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            occ.routine_id,
            occ.goal_id,
            userId,
            payload.rescheduleDate,
            payload.rescheduleTime,
            occ.expected_minutes,
            childStatus,
            `Rescheduled from ${formatShortDate(originalDate)}`,
            nextCount,
            occ.id
          ]
        );

        await tx.query(
          `INSERT INTO activity_history_events
            (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
           VALUES (?, ?, ?, ?, 'rescheduled', ?, 'Rescheduled', ?)`,
          [occ.id, occ.routine_id, occ.goal_id, userId, occ.status, detail]
        );

        const updatedRows = await tx.query(
          `SELECT ao.*, r.name AS routine_name, r.minimum_effort, r.allow_minimum, g.title AS goal_title
           FROM activity_occurrences ao
           INNER JOIN routines r ON r.id = ao.routine_id
           INNER JOIN goals g ON g.id = ao.goal_id
           WHERE ao.id = ? LIMIT 1`,
          [occ.id]
        );

        return {
          occurrence: sanitizeOccurrence(updatedRows[0], currentMinutes),
          message: `Rescheduled ${occ.routine_name} to ${targetLabel}.`
        };
      }

      if (payload.action === 'minimum') {
        if (!routineAllowsMinimum({ minimum_effort: occ.minimum_effort, allow_minimum: occ.allow_minimum })) {
          throw new AppError(
            400,
            'Minimum-version completion is not allowed for this routine.',
            'MINIMUM_NOT_ALLOWED'
          );
        }
      }

      let actualMinutes = occ.actual_minutes;
      let actualDetail = null;
      let skipReason = null;

      if (payload.action === 'complete') {
        actualMinutes = Number(occ.expected_minutes);
        actualDetail = `Completed (${actualMinutes} min)`;
      } else if (payload.action === 'minimum') {
        actualDetail = `Logged ${occ.minimum_effort}`;
      } else if (payload.action === 'partial') {
        const trimmed = payload.partialDetail.trim();
        actualDetail = `Logged: ${trimmed}`;
        if (payload.actualMinutes) {
          actualMinutes = payload.actualMinutes;
        }
      } else if (payload.action === 'skip') {
        skipReason = payload.skipReason?.trim() || null;
        actualDetail = skipReason || 'Skipped for today';
      }

      await tx.query(
        `UPDATE activity_occurrences
         SET status = ?,
             actual_minutes = ?,
             actual_detail = ?,
             skip_reason = ?,
             checked_in_at = UTC_TIMESTAMP()
         WHERE id = ? AND user_id = ?`,
        [targetStatus, actualMinutes ?? null, actualDetail, skipReason, occ.id, userId]
      );

      const eventType =
        occ.status === 'Pending' || occ.status === 'Upcoming' || occ.status === 'Missed'
          ? 'checkin'
          : 'checkin_updated';

      await tx.query(
        `INSERT INTO activity_history_events
          (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [occ.id, occ.routine_id, occ.goal_id, userId, eventType, occ.status, targetStatus, actualDetail]
      );

      const updatedRows = await tx.query(
        `SELECT ao.*, r.name AS routine_name, r.minimum_effort, r.allow_minimum, g.title AS goal_title
         FROM activity_occurrences ao
         INNER JOIN routines r ON r.id = ao.routine_id
         INNER JOIN goals g ON g.id = ao.goal_id
         WHERE ao.id = ? LIMIT 1`,
        [occ.id]
      );

      return {
        occurrence: sanitizeOccurrence(updatedRows[0], currentMinutes),
        message: `${occ.routine_name} marked as ${targetStatus}.`
      };
    });
  }

  async function applyRecovery({ userId, decisions = [] }) {
    const now = nowProvider();

    return db.withTransaction(async (tx) => {
      const userRows = await tx.query(
        `SELECT id, full_name, email, last_recovery_ack_date, timezone
         FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      const zoned = getZonedDateAndMinutes(now, userRows[0]?.timezone || 'UTC');
      const todayIso = zoned.isoDate;
      const currentMinutes = zoned.minutes;
      for (const item of decisions) {
        const routineRows = await tx.query(
          `SELECT id, goal_id, name, status, expected_minutes, preferred_time
           FROM routines
           WHERE id = ? AND user_id = ?
           LIMIT 1`,
          [item.routineId, userId]
        );
        if (routineRows.length === 0) {
          throw new AppError(404, 'Routine not found.', 'ROUTINE_NOT_FOUND');
        }
        const routine = routineRows[0];

        if (item.decision === 'pause') {
          await tx.query(
            `UPDATE routines SET status = 'Paused' WHERE id = ? AND user_id = ?`,
            [routine.id, userId]
          );
          await tx.query(
            `DELETE FROM activity_occurrences
             WHERE routine_id = ? AND user_id = ? AND scheduled_date = ? AND status IN ('Pending', 'Upcoming')`,
            [routine.id, userId, todayIso]
          );
          await tx.query(
            `INSERT INTO activity_history_events
              (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
             VALUES (NULL, ?, ?, ?, 'recovery_paused', ?, 'Paused', 'Paused during recovery check-in')`,
            [routine.id, routine.goal_id, userId, routine.status]
          );
        } else if (item.decision === 'adjust') {
          const nextMinutes = item.expectedMinutes ?? Number(routine.expected_minutes);
          const nextTime = item.preferredTime ?? routine.preferred_time;
          await tx.query(
            `UPDATE routines
             SET status = 'Active', expected_minutes = ?, preferred_time = ?
             WHERE id = ? AND user_id = ?`,
            [nextMinutes, nextTime, routine.id, userId]
          );

          const todayOcc = await tx.query(
            `SELECT id, status FROM activity_occurrences
             WHERE routine_id = ? AND user_id = ? AND scheduled_date = ? LIMIT 1`,
            [routine.id, userId, todayIso]
          );
          const timeMin = parseTimeMinutes(nextTime);
          const nextStatus = timeMin !== null && timeMin > currentMinutes ? 'Upcoming' : 'Pending';
          if (todayOcc.length > 0 && (todayOcc[0].status === 'Pending' || todayOcc[0].status === 'Upcoming')) {
            await tx.query(
              `UPDATE activity_occurrences
               SET expected_minutes = ?, scheduled_time = ?, status = ?
               WHERE id = ? AND user_id = ?`,
              [nextMinutes, nextTime, nextStatus, todayOcc[0].id, userId]
            );
          } else if (todayOcc.length === 0) {
            await tx.query(
              `INSERT INTO activity_occurrences
                (routine_id, goal_id, user_id, scheduled_date, scheduled_time, expected_minutes, status)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [routine.id, routine.goal_id, userId, todayIso, nextTime, nextMinutes, nextStatus]
            );
          }

          await tx.query(
            `INSERT INTO activity_history_events
              (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
             VALUES (NULL, ?, ?, ?, 'recovery_adjusted', ?, 'Active', ?)`,
            [routine.id, routine.goal_id, userId, routine.status, `Adjusted to ${nextTime} · ${nextMinutes} min`]
          );
        } else if (item.decision === 'resume') {
          await tx.query(
            `UPDATE routines SET status = 'Active' WHERE id = ? AND user_id = ?`,
            [routine.id, userId]
          );

          const todayOcc = await tx.query(
            `SELECT id FROM activity_occurrences
             WHERE routine_id = ? AND user_id = ? AND scheduled_date = ? LIMIT 1`,
            [routine.id, userId, todayIso]
          );
          if (todayOcc.length === 0) {
            const timeMin = parseTimeMinutes(routine.preferred_time);
            const nextStatus = timeMin !== null && timeMin > currentMinutes ? 'Upcoming' : 'Pending';
            await tx.query(
              `INSERT INTO activity_occurrences
                (routine_id, goal_id, user_id, scheduled_date, scheduled_time, expected_minutes, status)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                routine.id,
                routine.goal_id,
                userId,
                todayIso,
                routine.preferred_time,
                routine.expected_minutes,
                nextStatus
              ]
            );
          }

          await tx.query(
            `INSERT INTO activity_history_events
              (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
             VALUES (NULL, ?, ?, ?, 'recovery_resumed', ?, 'Active', 'Resumed during recovery check-in')`,
            [routine.id, routine.goal_id, userId, routine.status]
          );
        }
      }

      await tx.query(`UPDATE users SET last_recovery_ack_date = ? WHERE id = ?`, [
        todayIso,
        userId
      ]);

      return { ok: true };
    });
  }

  return {
    getDashboard,
    checkIn,
    applyRecovery
  };
}
