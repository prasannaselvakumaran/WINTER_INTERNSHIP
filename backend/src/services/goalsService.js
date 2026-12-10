import { AppError } from '../utils/AppError.js';
import { getZonedDateAndMinutes } from '../utils/dateUtils.js';
import { sanitizeRoutine } from './routinesService.js';
import { computeSummaryAndAdherence, normalizeIsoDate } from './accountabilityAnalytics.js';

export function sanitizeGoal(row) {
  let targetDate = null;
  if (row.target_date) {
    targetDate =
      row.target_date instanceof Date
        ? row.target_date.toISOString().slice(0, 10)
        : String(row.target_date).slice(0, 10);
  }
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    title: row.title,
    description: row.description ?? null,
    category: row.category,
    priority: row.priority,
    targetDate,
    status: row.status,
    outcomeSummary: row.outcome_summary ?? null,
    outcomeCurrent: Number(row.outcome_current ?? 0),
    outcomeTarget:
      row.outcome_target !== null && row.outcome_target !== undefined
        ? Number(row.outcome_target)
        : null,
    outcomeUnit: row.outcome_unit ?? null
  };
}

function formatGoalDate(val) {
  return normalizeIsoDate(val) || '';
}

export function createGoalsService({ db, nowProvider = () => new Date() }) {
  async function listGoals({ userId, status = null }) {
    if (status && status !== 'All') {
      const rows = await db.query(
        `SELECT * FROM goals WHERE user_id = ? AND status = ? ORDER BY created_at DESC, id DESC`,
        [userId, status]
      );
      return rows.map(sanitizeGoal);
    }

    const rows = await db.query(
      `SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC, id DESC`,
      [userId]
    );
    return rows.map(sanitizeGoal);
  }

  async function listGoalsWorkspace({ userId, status = null }) {
    const goals = await listGoals({ userId, status });
    const routineRows = await db.query(
      `SELECT * FROM routines WHERE user_id = ? ORDER BY created_at ASC, id ASC`,
      [userId]
    );
    const routines = routineRows.map(sanitizeRoutine);

    const occRows = await db.query(
      `SELECT ao.id, ao.goal_id, ao.routine_id, ao.scheduled_date, ao.status, ao.actual_detail, ao.actual_minutes, ao.expected_minutes, r.name AS routine_name
       FROM activity_occurrences ao
       INNER JOIN routines r ON r.id = ao.routine_id
       WHERE ao.user_id = ?
       ORDER BY ao.scheduled_date DESC, ao.id DESC`,
      [userId]
    );

    const historyRows = await db.query(
      `SELECT ahe.id, ahe.goal_id, ahe.routine_id, ahe.event_type, ahe.previous_status, ahe.new_status, ahe.detail, ahe.created_at, r.name AS routine_name
       FROM activity_history_events ahe
       INNER JOIN routines r ON r.id = ahe.routine_id
       WHERE ahe.user_id = ?
       ORDER BY ahe.created_at DESC, ahe.id DESC`,
      [userId]
    );

    const routinesByGoal = new Map();
    const routinesById = new Map();
    for (let idx = 0; idx < routines.length; idx += 1) {
      const r = routines[idx];
      routinesById.set(r.id, routineRows[idx]);
      if (!routinesByGoal.has(r.goalId)) routinesByGoal.set(r.goalId, []);
      routinesByGoal.get(r.goalId).push(r);
    }

    const occsByGoal = new Map();
    for (const o of occRows) {
      const gid = Number(o.goal_id);
      if (!occsByGoal.has(gid)) occsByGoal.set(gid, []);
      occsByGoal.get(gid).push(o);
    }

    const eventsByGoal = new Map();
    for (const ev of historyRows) {
      const gid = Number(ev.goal_id);
      if (!eventsByGoal.has(gid)) eventsByGoal.set(gid, []);
      eventsByGoal.get(gid).push(ev);
    }

    const enriched = goals.map((goal) => {
      const goalRoutines = routinesByGoal.get(goal.id) || [];
      const goalOccs = occsByGoal.get(goal.id) || [];
      const goalEvents = eventsByGoal.get(goal.id) || [];

      const goalSummary = computeSummaryAndAdherence(goalOccs, routinesById);
      const completedCount = goalSummary.qualifyingTotal;
      const adherencePct = goalSummary.adherencePct;

      let progressPct = adherencePct;
      if (goal.outcomeTarget && goal.outcomeTarget > 0) {
        progressPct = Math.min(100, Math.round((goal.outcomeCurrent / goal.outcomeTarget) * 100));
      }

      const history = [];
      for (const o of goalOccs) {
        if (o.status === 'Pending' || o.status === 'Upcoming') continue;
        history.push({
          id: `occ-${o.id}`,
          date: formatGoalDate(o.scheduled_date),
          routineName: o.routine_name,
          status: o.status,
          detail: o.actual_detail || (o.actual_minutes ? `${o.actual_minutes} min` : `${o.expected_minutes} min`)
        });
        if (history.length >= 8) break;
      }

      if (history.length === 0 && goalEvents.length > 0) {
        for (const ev of goalEvents.slice(0, 5)) {
          history.push({
            id: `ev-${ev.id}`,
            date: formatGoalDate(ev.created_at),
            routineName: ev.routine_name,
            status: ev.new_status || ev.event_type,
            detail: ev.detail || ev.event_type
          });
        }
      }

      const activeRoutines = goalRoutines.filter((r) => r.status === 'Active');
      const weeklySessions = activeRoutines.reduce((sum, r) => sum + r.weeklyTarget, 0);
      const weeklyMinutes = activeRoutines.reduce(
        (sum, r) => sum + r.weeklyTarget * r.expectedMinutes,
        0
      );

      return {
        ...goal,
        routines: goalRoutines,
        progress: progressPct,
        adherencePct,
        completedCount,
        eligibleCount: goalSummary.eligible,
        weeklySessions,
        weeklyMinutes,
        history
      };
    });

    return enriched;
  }

  async function getGoalById({ userId, goalId }, queryRunner = db) {
    const rows = await queryRunner.query(
      `SELECT * FROM goals WHERE id = ? AND user_id = ? LIMIT 1`,
      [goalId, userId]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'Goal not found.', 'GOAL_NOT_FOUND');
    }
    return sanitizeGoal(rows[0]);
  }

  async function createGoal({ userId, data }, queryRunner = db) {
    const result = await queryRunner.query(
      `INSERT INTO goals (user_id, title, description, category, priority, target_date, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Active') RETURNING id`,
      [
        userId,
        data.title,
        data.description ?? null,
        data.category,
        data.priority,
        data.targetDate ?? null
      ]
    );

    return getGoalById({ userId, goalId: result.insertId }, queryRunner);
  }

  async function updateGoal({ userId, goalId, data, userTimezone = 'UTC' }) {
    const todayIso = getZonedDateAndMinutes(nowProvider(), userTimezone).isoDate;

    return db.withTransaction(async (tx) => {
      const existing = await getGoalById({ userId, goalId }, tx);
      const next = {
        title: data.title ?? existing.title,
        description: data.description !== undefined ? data.description : existing.description,
        category: data.category ?? existing.category,
        priority: data.priority ?? existing.priority,
        targetDate: data.targetDate !== undefined ? data.targetDate : existing.targetDate,
        status: data.status ?? existing.status
      };

      await tx.query(
        `UPDATE goals
         SET title = ?, description = ?, category = ?, priority = ?, target_date = ?, status = ?
         WHERE id = ? AND user_id = ?`,
        [
          next.title,
          next.description,
          next.category,
          next.priority,
          next.targetDate,
          next.status,
          goalId,
          userId
        ]
      );

      if (next.status === 'Paused' || next.status === 'Archived') {
        // Stop unlogged future/today occurrences without deleting historical records
        await tx.query(
          `DELETE FROM activity_occurrences
           WHERE goal_id = ? AND user_id = ? AND scheduled_date >= ? AND status IN ('Pending', 'Upcoming')`,
          [goalId, userId, todayIso]
        );
      }

      if (next.status === 'Archived' && existing.status !== 'Archived') {
        await tx.query(
          `UPDATE routines
           SET status = 'Archived'
           WHERE goal_id = ? AND user_id = ? AND status != 'Archived'`,
          [goalId, userId]
        );
      }

      const hasOutcomePatch =
        data.outcomeSummary !== undefined ||
        data.outcomeCurrent !== undefined ||
        data.outcomeTarget !== undefined ||
        data.outcomeUnit !== undefined;
      if (hasOutcomePatch) {
        await tx.query(
          `UPDATE goals
           SET outcome_summary = ?, outcome_current = ?, outcome_target = ?, outcome_unit = ?
           WHERE id = ? AND user_id = ?`,
          [
            data.outcomeSummary !== undefined ? data.outcomeSummary : existing.outcomeSummary,
            data.outcomeCurrent !== undefined ? data.outcomeCurrent : existing.outcomeCurrent,
            data.outcomeTarget !== undefined ? data.outcomeTarget : existing.outcomeTarget,
            data.outcomeUnit !== undefined ? data.outcomeUnit : existing.outcomeUnit,
            goalId,
            userId
          ]
        );
      }

      return getGoalById({ userId, goalId }, tx);
    });
  }

  return {
    listGoals,
    listGoalsWorkspace,
    getGoalById,
    createGoal,
    updateGoal
  };
}
