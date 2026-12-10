import { AppError } from '../utils/AppError.js';
import { getWeekdayShort, getZonedDateAndMinutes, parseTimeMinutes } from '../utils/dateUtils.js';
import { WEEKDAYS } from '../validators/goalsValidators.js';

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

export function sanitizeRoutine(row) {
  return {
    id: Number(row.id),
    goalId: Number(row.goal_id),
    userId: Number(row.user_id),
    name: row.name,
    scheduleType: row.schedule_type,
    scheduledDays: parseScheduledDays(row.scheduled_days),
    weeklyTarget: Number(row.weekly_target),
    preferredTime: row.preferred_time,
    expectedMinutes: Number(row.expected_minutes),
    minimumEffort: row.minimum_effort,
    allowMinimum: row.allow_minimum === undefined ? true : Boolean(row.allow_minimum),
    reminderSetting: row.reminder_setting,
    status: row.status
  };
}

export function createRoutinesService({ db, nowProvider = () => new Date() }) {
  async function listRoutines({ userId, goalId = null }) {
    if (goalId) {
      const rows = await db.query(
        `SELECT * FROM routines WHERE user_id = ? AND goal_id = ? ORDER BY created_at ASC, id ASC`,
        [userId, goalId]
      );
      return rows.map(sanitizeRoutine);
    }

    const rows = await db.query(
      `SELECT * FROM routines WHERE user_id = ? ORDER BY created_at ASC, id ASC`,
      [userId]
    );
    return rows.map(sanitizeRoutine);
  }

  async function getRoutineById({ userId, routineId }, queryRunner = db) {
    const rows = await queryRunner.query(
      `SELECT * FROM routines WHERE id = ? AND user_id = ? LIMIT 1`,
      [routineId, userId]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'Routine not found.', 'ROUTINE_NOT_FOUND');
    }
    return sanitizeRoutine(rows[0]);
  }

  async function syncTodayOccurrenceForRoutine({ routine, goalStatus, userId, userTimezone = 'UTC' }, queryRunner = db) {
    const now = nowProvider();
    const zoned = getZonedDateAndMinutes(now, userTimezone);
    const todayIso = zoned.isoDate;
    const todayShort = getWeekdayShort(todayIso);
    const currentMinutes = zoned.minutes;

    const appliesToday =
      routine.status === 'Active' &&
      goalStatus === 'Active' &&
      (routine.scheduleType === 'flexible' || routine.scheduledDays.includes(todayShort));

    if (!appliesToday) {
      // Stop unlogged future/today occurrences without deleting historical records
      await queryRunner.query(
        `DELETE FROM activity_occurrences
         WHERE routine_id = ? AND user_id = ? AND scheduled_date >= ? AND status IN ('Pending', 'Upcoming')`,
        [routine.id, userId, todayIso]
      );
      return;
    }

    const existingToday = await queryRunner.query(
      `SELECT id, status FROM activity_occurrences
       WHERE routine_id = ? AND user_id = ? AND scheduled_date = ?
       LIMIT 1`,
      [routine.id, userId, todayIso]
    );

    const timeMin = parseTimeMinutes(routine.preferredTime);
    const nextStatus = timeMin !== null && timeMin > currentMinutes ? 'Upcoming' : 'Pending';

    if (existingToday.length === 0) {
      await queryRunner.query(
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
          nextStatus
        ]
      );
      return;
    }

    const occ = existingToday[0];
    // Never rewrite past or already-checked-in activity records; update only today's unlogged occurrence
    if (occ.status === 'Pending' || occ.status === 'Upcoming') {
      await queryRunner.query(
        `UPDATE activity_occurrences
         SET goal_id = ?, scheduled_time = ?, expected_minutes = ?, status = ?
         WHERE id = ? AND user_id = ?`,
        [routine.goalId, routine.preferredTime, routine.expectedMinutes, nextStatus, occ.id, userId]
      );
    }
  }

  async function createRoutine({ userId, goalId, data, userTimezone = 'UTC' }, queryRunner = db) {
    const goalRows = await queryRunner.query(
      `SELECT id, status FROM goals WHERE id = ? AND user_id = ? LIMIT 1`,
      [goalId, userId]
    );
    if (goalRows.length === 0) {
      throw new AppError(404, 'Goal not found.', 'GOAL_NOT_FOUND');
    }
    if (goalRows[0].status === 'Archived') {
      throw new AppError(
        400,
        'Restore the archived goal before adding a new routine.',
        'GOAL_ARCHIVED'
      );
    }

    const result = await queryRunner.query(
      `INSERT INTO routines
        (goal_id, user_id, name, schedule_type, scheduled_days, weekly_target, preferred_time, expected_minutes, minimum_effort, reminder_setting, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active') RETURNING id`,
      [
        goalId,
        userId,
        data.name,
        data.scheduleType,
        JSON.stringify(data.scheduledDays),
        data.weeklyTarget,
        data.preferredTime,
        data.expectedMinutes,
        data.minimumEffort,
        data.reminderSetting
      ]
    );

    const createdRoutine = await getRoutineById({ userId, routineId: result.insertId }, queryRunner);

    await queryRunner.query(
      `INSERT INTO activity_history_events
        (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
       VALUES (NULL, ?, ?, ?, 'routine_created', NULL, 'Active', ?)`,
      [
        createdRoutine.id,
        createdRoutine.goalId,
        userId,
        `Created ${createdRoutine.name} (${createdRoutine.weeklyTarget}x / week · ${createdRoutine.expectedMinutes} min)`
      ]
    );

    await syncTodayOccurrenceForRoutine(
      { routine: createdRoutine, goalStatus: goalRows[0].status, userId, userTimezone },
      queryRunner
    );

    return createdRoutine;
  }

  async function updateRoutine({ userId, routineId, data, userTimezone = 'UTC' }) {
    return db.withTransaction(async (tx) => {
      const rows = await tx.query(
        `SELECT * FROM routines WHERE id = ? AND user_id = ? LIMIT 1 FOR UPDATE`,
        [routineId, userId]
      );
      if (rows.length === 0) {
        throw new AppError(404, 'Routine not found.', 'ROUTINE_NOT_FOUND');
      }
      const existing = sanitizeRoutine(rows[0]);

      const nextGoalId = data.goalId ?? existing.goalId;
      const goalRows = await tx.query(
        `SELECT id, status FROM goals WHERE id = ? AND user_id = ? LIMIT 1`,
        [nextGoalId, userId]
      );
      if (goalRows.length === 0) {
        throw new AppError(404, 'Goal not found.', 'GOAL_NOT_FOUND');
      }

      const nextStatus = data.status ?? existing.status;
      if (goalRows[0].status === 'Archived' && nextStatus !== 'Archived') {
        throw new AppError(
          400,
          'Restore the parent goal before activating this routine.',
          'GOAL_ARCHIVED'
        );
      }

      const nextScheduleType = data.scheduleType ?? existing.scheduleType;
      let nextDays = existing.scheduledDays;
      let nextWeeklyTarget = existing.weeklyTarget;

      if (data.scheduleType !== undefined) {
        if (nextScheduleType === 'fixed') {
          nextDays = WEEKDAYS.filter((d) => (data.scheduledDays || []).includes(d));
          nextWeeklyTarget = nextDays.length;
        } else {
          nextDays = [];
          nextWeeklyTarget = Number(data.weeklyTarget || existing.weeklyTarget || 3);
        }
      }

      const next = {
        goalId: nextGoalId,
        name: data.name ?? existing.name,
        scheduleType: nextScheduleType,
        scheduledDays: nextDays,
        weeklyTarget: nextWeeklyTarget,
        preferredTime: data.preferredTime ?? existing.preferredTime,
        expectedMinutes: data.expectedMinutes ?? existing.expectedMinutes,
        minimumEffort: data.minimumEffort ?? existing.minimumEffort,
        reminderSetting: data.reminderSetting ?? existing.reminderSetting,
        status: nextStatus
      };

      await tx.query(
        `UPDATE routines
         SET goal_id = ?, name = ?, schedule_type = ?, scheduled_days = ?, weekly_target = ?, preferred_time = ?, expected_minutes = ?, minimum_effort = ?, reminder_setting = ?, status = ?
         WHERE id = ? AND user_id = ?`,
        [
          next.goalId,
          next.name,
          next.scheduleType,
          JSON.stringify(next.scheduledDays),
          next.weeklyTarget,
          next.preferredTime,
          next.expectedMinutes,
          next.minimumEffort,
          next.reminderSetting,
          next.status,
          routineId,
          userId
        ]
      );

      const updatedRoutine = await getRoutineById({ userId, routineId }, tx);

      const statusChanged = existing.status !== updatedRoutine.status;
      const eventType = statusChanged
        ? updatedRoutine.status === 'Paused'
          ? 'routine_paused'
          : updatedRoutine.status === 'Archived'
            ? 'routine_archived'
            : 'routine_resumed'
        : 'routine_updated';

      await tx.query(
        `INSERT INTO activity_history_events
          (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
         VALUES (NULL, ?, ?, ?, ?, ?, ?, ?)`,
        [
          updatedRoutine.id,
          updatedRoutine.goalId,
          userId,
          eventType,
          existing.status,
          updatedRoutine.status,
          statusChanged
            ? `${updatedRoutine.name} set to ${updatedRoutine.status}`
            : `Updated schedule (${updatedRoutine.weeklyTarget}x / week · ${updatedRoutine.preferredTime} · ${updatedRoutine.expectedMinutes} min)`
        ]
      );

      await syncTodayOccurrenceForRoutine(
        { routine: updatedRoutine, goalStatus: goalRows[0].status, userId, userTimezone },
        tx
      );

      return updatedRoutine;
    });
  }

  return {
    listRoutines,
    getRoutineById,
    createRoutine,
    updateRoutine
  };
}
