import { AppError } from '../utils/AppError.js';
import {
  addDaysIso,
  formatShortDate,
  getMondayOfWeek,
  getWeekdayShort,
  getZonedDateAndMinutes,
  parseTimeMinutes,
  toIsoDate
} from '../utils/dateUtils.js';
import {
  computeStreaks,
  computeSummaryAndAdherence,
  isQualifyingCompletion,
  normalizeIsoDate,
  rolloverPastUnloggedOccurrences,
  routineAllowsMinimum
} from './accountabilityAnalytics.js';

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

function buildEffortLabel(occ) {
  if (occ.actual_detail) return occ.actual_detail;
  if (occ.status === 'Skipped') return occ.skip_reason || 'Skipped';
  if (occ.status === 'Rescheduled' && occ.rescheduled_to_date) {
    return `Moved to ${formatShortDate(normalizeIsoDate(occ.rescheduled_to_date))}${
      occ.rescheduled_to_time ? ` · ${occ.rescheduled_to_time}` : ''
    }`;
  }
  if (occ.actual_minutes !== null && occ.actual_minutes !== undefined) {
    return `${occ.actual_minutes} min`;
  }
  return `${Number(occ.expected_minutes)} min planned`;
}

function resolveDayState({ records, counts, isToday, isRestDay }) {
  if (records.length === 0) {
    if (isToday) return 'today';
    return isRestDay ? 'rest' : 'none';
  }
  if (counts.missed > 0) return 'missed';
  if (counts.pending > 0 || counts.upcoming > 0) return isToday ? 'today' : 'partial';

  const nonRescheduled = records.length - counts.rescheduled;
  if (nonRescheduled === 0 && counts.rescheduled > 0) return 'rescheduled';
  if (nonRescheduled > 0 && counts.qualifyingTotal === nonRescheduled) return 'completed';
  if (nonRescheduled > 0 && counts.skipped === nonRescheduled) return 'skipped';
  return 'partial';
}

function buildGoalOutcome(goalRow, summary) {
  const outcomeSummary = goalRow.outcome_summary ?? null;
  const current = Number(goalRow.outcome_current ?? 0);
  const target =
    goalRow.outcome_target !== null && goalRow.outcome_target !== undefined
      ? Number(goalRow.outcome_target)
      : null;
  const unit = goalRow.outcome_unit ?? null;
  const hasTarget = target !== null && target > 0;
  const pct = hasTarget ? Math.min(100, Math.round((current / target) * 100)) : null;

  let label;
  if (outcomeSummary && hasTarget) {
    label = `${outcomeSummary} (${current} of ${target}${unit ? ` ${unit}` : ''})`;
  } else if (hasTarget) {
    label = `${current} of ${target}${unit ? ` ${unit}` : ' milestones'} completed`;
  } else if (outcomeSummary) {
    label = outcomeSummary;
  } else if (summary.qualifyingTotal > 0) {
    label = `No milestone target set yet (${summary.completed} full + ${summary.qualifyingMinimumCompleted} qualifying minimum logged; tracked separately from adherence)`;
  } else {
    label = 'No outcome milestone recorded yet';
  }

  return {
    hasTarget,
    summary: outcomeSummary,
    current,
    target,
    unit,
    pct,
    label
  };
}

function getTimeBucket(timeStr) {
  const mins = parseTimeMinutes(timeStr);
  if (mins === null) return 'Flexible';
  if (mins < 12 * 60) return 'Morning';
  if (mins < 17 * 60) return 'Afternoon';
  return 'Evening';
}

function computeBehaviouralInsights({ rangeOccs, routinesById }) {
  const insights = [];
  if (rangeOccs.length === 0) return insights;

  // 1. Time-of-day follow-through (requires >= 2 eligible commitments)
  const bucketStats = new Map();
  for (const occ of rangeOccs) {
    if (occ.status === 'Pending' || occ.status === 'Upcoming' || occ.status === 'Rescheduled') continue;
    const bucket = getTimeBucket(occ.scheduled_time);
    if (!bucketStats.has(bucket)) bucketStats.set(bucket, { ok: 0, total: 0 });
    const entry = bucketStats.get(bucket);
    entry.total += 1;
    if (isQualifyingCompletion(occ, routinesById.get(Number(occ.routine_id)) || null)) {
      entry.ok += 1;
    }
  }

  let bestBucket = null;
  let bestBucketPct = -1;
  for (const [bucket, st] of bucketStats.entries()) {
    if (st.total >= 2) {
      const pct = Math.round((st.ok / st.total) * 100);
      if (pct >= 50 && pct > bestBucketPct) {
        bestBucketPct = pct;
        bestBucket = { bucket, ...st, pct };
      }
    }
  }
  if (bestBucket) {
    insights.push({
      id: 'strongest-window',
      icon: 'wb_sunny',
      tone: 'success',
      title: 'Strongest follow-through',
      description: `${bestBucket.bucket} sessions reached ${bestBucket.pct}% completion (${bestBucket.ok} of ${bestBucket.total} eligible check-ins).`,
      ctaTo: null
    });
  }

  // 2. Frequently postponed routines (>= 2 reschedules in range)
  const rescheduleByRoutine = new Map();
  for (const occ of rangeOccs) {
    if (occ.status === 'Rescheduled' || Number(occ.reschedule_count || 0) >= 2) {
      const rid = Number(occ.routine_id);
      rescheduleByRoutine.set(rid, (rescheduleByRoutine.get(rid) || 0) + 1);
    }
  }
  let topPostponed = null;
  for (const [rid, count] of rescheduleByRoutine.entries()) {
    if (count >= 2 && (!topPostponed || count > topPostponed.count)) {
      topPostponed = { rid, count };
    }
  }
  if (topPostponed) {
    const r = routinesById.get(topPostponed.rid);
    if (r) {
      insights.push({
        id: 'frequently-postponed',
        icon: 'event_repeat',
        tone: 'primary',
        title: 'Frequently postponed',
        description: `${r.name} was rescheduled ${topPostponed.count} times at ${r.preferred_time}. Trying a less crowded time window may improve reliability.`,
        ctaTo: '/goals-routines'
      });
    }
  }

  // 3. Most consistent routine (>= 2 eligible check-ins and >= 70% qualifying)
  const statsByRoutine = new Map();
  for (const occ of rangeOccs) {
    if (occ.status === 'Pending' || occ.status === 'Upcoming' || occ.status === 'Rescheduled') continue;
    const rid = Number(occ.routine_id);
    if (!statsByRoutine.has(rid)) statsByRoutine.set(rid, { ok: 0, total: 0 });
    const entry = statsByRoutine.get(rid);
    entry.total += 1;
    if (isQualifyingCompletion(occ, routinesById.get(rid) || null)) entry.ok += 1;
  }

  let mostConsistent = null;
  for (const [rid, st] of statsByRoutine.entries()) {
    if (st.total >= 2) {
      const pct = Math.round((st.ok / st.total) * 100);
      if (
        pct >= 70 &&
        (!mostConsistent || pct > mostConsistent.pct || (pct === mostConsistent.pct && st.ok > mostConsistent.ok))
      ) {
        mostConsistent = { rid, ...st, pct };
      }
    }
  }
  if (mostConsistent) {
    const r = routinesById.get(mostConsistent.rid);
    if (r) {
      insights.push({
        id: 'most-consistent',
        icon: 'verified',
        tone: 'success',
        title: 'Most consistent routine',
        description: `${r.name} was completed ${mostConsistent.ok} of ${mostConsistent.total} scheduled commitments (${mostConsistent.pct}%).`,
        ctaTo: null
      });
    }
  }

  // 4. Weekday friction (keeps skipped and missed explicitly distinct)
  const frictionByDay = new Map();
  for (const occ of rangeOccs) {
    if (occ.status !== 'Missed' && occ.status !== 'Skipped') continue;
    const day = getWeekdayShort(normalizeIsoDate(occ.scheduled_date));
    if (!frictionByDay.has(day)) frictionByDay.set(day, { missed: 0, skipped: 0 });
    const entry = frictionByDay.get(day);
    if (occ.status === 'Missed') entry.missed += 1;
    else entry.skipped += 1;
  }

  let worstDay = null;
  for (const [day, counts] of frictionByDay.entries()) {
    const total = counts.missed + counts.skipped;
    if (total >= 2 && (!worstDay || total > worstDay.total)) {
      worstDay = { day, ...counts, total };
    }
  }
  if (worstDay) {
    const parts = [];
    if (worstDay.missed > 0) parts.push(`${worstDay.missed} missed`);
    if (worstDay.skipped > 0) parts.push(`${worstDay.skipped} intentional skip${worstDay.skipped === 1 ? '' : 's'}`);
    insights.push({
      id: 'schedule-adjustment',
      icon: 'tune',
      tone: 'neutral',
      title: 'Schedule adjustment',
      description: `${worstDay.day} commitments had ${parts.join(' and ')}. Lightening ${worstDay.day} volume or adjusting fallback expectations can raise consistency.`,
      ctaTo: '/goals-routines'
    });
  }

  return insights;
}

function sanitizeReflection(row, weekStartIso) {
  if (!row) {
    return {
      weekStartDate: weekStartIso,
      wentWell: '',
      barriers: '',
      scheduleRealistic: '',
      nextWeekChange: '',
      updatedAt: null
    };
  }
  return {
    weekStartDate: normalizeIsoDate(row.week_start_date) || weekStartIso,
    wentWell: row.went_well || '',
    barriers: row.barriers || '',
    scheduleRealistic: row.schedule_realistic || '',
    nextWeekChange: row.next_week_change || '',
    updatedAt: row.updated_at || null
  };
}

export function createProgressService({ db, nowProvider = () => new Date() }) {
  async function getProgress({ userId, rangeDays = 7, goalId = 'all', routineId = 'all' }) {
    const now = nowProvider();

    return db.withTransaction(async (tx) => {
      const userRows = await tx.query(
        `SELECT id, full_name, email, last_recovery_ack_date, timezone FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      if (userRows.length === 0) {
        throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
      }
      const userTimezone = userRows[0]?.timezone || 'UTC';
      const todayIso = getZonedDateAndMinutes(now, userTimezone).isoDate;
      const startDate = addDaysIso(todayIso, -(rangeDays - 1));
      const weekStartIso = getMondayOfWeek(todayIso);

      await rolloverPastUnloggedOccurrences(tx, userId, todayIso);

      const goalRows = await tx.query(
        `SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC, id DESC`,
        [userId]
      );
      const routineRows = await tx.query(
        `SELECT * FROM routines WHERE user_id = ? ORDER BY created_at ASC, id ASC`,
        [userId]
      );

      const goalsById = new Map(goalRows.map((g) => [Number(g.id), g]));
      const routinesById = new Map(routineRows.map((r) => [Number(r.id), r]));

      if (goalId !== 'all' && !goalsById.has(Number(goalId))) {
        throw new AppError(404, 'Goal not found.', 'GOAL_NOT_FOUND');
      }
      if (routineId !== 'all') {
        const foundRoutine = routinesById.get(Number(routineId));
        if (!foundRoutine) {
          throw new AppError(404, 'Routine not found.', 'ROUTINE_NOT_FOUND');
        }
        if (goalId !== 'all' && Number(foundRoutine.goal_id) !== Number(goalId)) {
          throw new AppError(
            400,
            'Selected routine does not belong to the selected goal.',
            'VALIDATION_ERROR'
          );
        }
      }

      const occRows = await tx.query(
        `SELECT ao.id, ao.routine_id, ao.goal_id, ao.scheduled_date, ao.scheduled_time,
                ao.expected_minutes, ao.status, ao.actual_minutes, ao.actual_detail,
                ao.skip_reason, ao.rescheduled_to_date, ao.rescheduled_to_time, ao.reschedule_count
         FROM activity_occurrences ao
         WHERE ao.user_id = ? AND ao.scheduled_date <= ?
         ORDER BY ao.scheduled_date ASC, ao.id ASC`,
        [userId, todayIso]
      );

      const scopedAllOccs = occRows.filter((occ) => {
        if (goalId !== 'all' && Number(occ.goal_id) !== Number(goalId)) return false;
        if (routineId !== 'all' && Number(occ.routine_id) !== Number(routineId)) return false;
        return true;
      });

      const rangeOccs = scopedAllOccs.filter((occ) => {
        const d = normalizeIsoDate(occ.scheduled_date);
        return d >= startDate && d <= todayIso;
      });

      const summaryBase = computeSummaryAndAdherence(rangeOccs, routinesById);
      const summary = {
        ...summaryBase,
        formula:
          'Calculated as (Fully completed + Qualifying minimum-version completed) ÷ Eligible scheduled commitments. Rest days, unlogged upcoming items, and rescheduled commitments are excluded.'
      };

      const streaksBase = computeStreaks(scopedAllOccs, todayIso, routinesById);
      const streaks = {
        ...streaksBase,
        explanation:
          'Streaks count scheduled days only. Rest days and paused routines never break consistency, rescheduled items are not completions, and minimum-version completions count only when allowed by the routine.'
      };

      // Build daily history buckets from startDate through todayIso
      const scopedActiveRoutines = routineRows.filter((r) => {
        const g = goalsById.get(Number(r.goal_id));
        if (!g || g.status !== 'Active' || r.status !== 'Active') return false;
        if (goalId !== 'all' && Number(r.goal_id) !== Number(goalId)) return false;
        if (routineId !== 'all' && Number(r.id) !== Number(routineId)) return false;
        return true;
      });

      const occsByDate = new Map();
      for (const occ of rangeOccs) {
        const d = normalizeIsoDate(occ.scheduled_date);
        if (!occsByDate.has(d)) occsByDate.set(d, []);
        occsByDate.get(d).push(occ);
      }

      const dailyHistory = [];
      for (let offset = 0; offset < rangeDays; offset += 1) {
        const date = addDaysIso(startDate, offset);
        const weekdayShort = getWeekdayShort(date);
        const isToday = date === todayIso;
        const dayOccs = occsByDate.get(date) || [];

        const hasFixedForDay = scopedActiveRoutines.some((r) => {
          if (r.schedule_type !== 'fixed') return false;
          return parseScheduledDays(r.scheduled_days).includes(weekdayShort);
        });
        const isRestDay = dayOccs.length === 0 && !hasFixedForDay;

        const records = dayOccs.map((occ) => {
          const routine = routinesById.get(Number(occ.routine_id));
          const goal = goalsById.get(Number(occ.goal_id));
          const minAllowed = routineAllowsMinimum(routine);
          return {
            id: Number(occ.id),
            routineId: Number(occ.routine_id),
            goalId: Number(occ.goal_id),
            routineName: routine?.name || 'Routine',
            goalTitle: goal?.title || 'Goal',
            scheduledTime: occ.scheduled_time,
            expectedMinutes: Number(occ.expected_minutes),
            actualMinutes:
              occ.actual_minutes !== null && occ.actual_minutes !== undefined
                ? Number(occ.actual_minutes)
                : null,
            status: occ.status,
            minimumAllowed: minAllowed,
            minimumQualifies: isQualifyingCompletion(occ, routine),
            effortLabel: buildEffortLabel(occ),
            skipReason: occ.skip_reason ?? null,
            rescheduledToDate: normalizeIsoDate(occ.rescheduled_to_date),
            rescheduledToTime: occ.rescheduled_to_time ?? null
          };
        });

        const daySummary = computeSummaryAndAdherence(dayOccs, routinesById);
        const dayState = resolveDayState({
          records,
          counts: daySummary,
          isToday,
          isRestDay
        });

        let label = formatShortDate(date);
        if (isToday) label = `${label} (Today)`;
        else if (isRestDay) label = `${label} (Rest day)`;

        dailyHistory.push({
          date,
          weekdayShort,
          dayNum: String(Number(date.slice(8, 10))),
          label,
          isToday,
          isRestDay,
          dayState,
          counts: {
            completed: daySummary.completed,
            minimumCompleted: daySummary.minimumCompleted,
            qualifyingMinimumCompleted: daySummary.qualifyingMinimumCompleted,
            partiallyCompleted: daySummary.partiallyCompleted,
            skipped: daySummary.skipped,
            missed: daySummary.missed,
            rescheduled: daySummary.rescheduled,
            pending: daySummary.pending,
            upcoming: daySummary.upcoming,
            total: records.length,
            qualifyingTotal: daySummary.qualifyingTotal,
            eligible: daySummary.eligible,
            adherencePct: daySummary.adherencePct
          },
          records
        });
      }

      // Build Goal outcomes vs Routine adherence cards (strictly separated)
      const relevantGoals = goalRows.filter((g) => {
        if (goalId !== 'all' && Number(g.id) !== Number(goalId)) return false;
        if (routineId !== 'all') {
          const targetRoutine = routinesById.get(Number(routineId));
          return targetRoutine && Number(targetRoutine.goal_id) === Number(g.id);
        }
        const hasRangeOccs = rangeOccs.some((o) => Number(o.goal_id) === Number(g.id));
        return g.status !== 'Archived' || hasRangeOccs;
      });

      const goalProgress = relevantGoals.map((g) => {
        const gid = Number(g.id);
        const goalOccs = rangeOccs.filter((o) => Number(o.goal_id) === gid);
        const goalSummary = computeSummaryAndAdherence(goalOccs, routinesById);

        const goalRoutines = routineRows
          .filter((r) => {
            if (Number(r.goal_id) !== gid) return false;
            if (routineId !== 'all' && Number(r.id) !== Number(routineId)) return false;
            const hasOccs = goalOccs.some((o) => Number(o.routine_id) === Number(r.id));
            return r.status !== 'Archived' || hasOccs;
          })
          .map((r) => {
            const rOccs = goalOccs.filter((o) => Number(o.routine_id) === Number(r.id));
            const rSummary = computeSummaryAndAdherence(rOccs, routinesById);
            return {
              routineId: Number(r.id),
              name: r.name,
              status: r.status,
              allowsMinimum: routineAllowsMinimum(r),
              adherencePct: rSummary.adherencePct,
              qualifyingCompletions: rSummary.qualifyingTotal,
              eligibleCount: rSummary.eligible
            };
          });

        return {
          goalId: gid,
          title: g.title,
          status: g.status,
          routineAdherencePct: goalSummary.adherencePct,
          qualifyingCompletions: goalSummary.qualifyingTotal,
          eligibleCount: goalSummary.eligible,
          completedCount: goalSummary.completed,
          minimumCompletedCount: goalSummary.minimumCompleted,
          qualifyingMinimumCount: goalSummary.qualifyingMinimumCompleted,
          partiallyCompletedCount: goalSummary.partiallyCompleted,
          skippedCount: goalSummary.skipped,
          missedCount: goalSummary.missed,
          rescheduledCount: goalSummary.rescheduled,
          outcome: buildGoalOutcome(g, goalSummary),
          routines: goalRoutines
        };
      });

      const insights = computeBehaviouralInsights({ rangeOccs, routinesById });

      const reflectionRows = await tx.query(
        `SELECT * FROM weekly_reflections
         WHERE user_id = ? AND week_start_date = ?
         LIMIT 1`,
        [userId, weekStartIso]
      );

      const availableRoutines = routineRows
        .filter((r) => goalId === 'all' || Number(r.goal_id) === Number(goalId))
        .map((r) => ({
          id: Number(r.id),
          goalId: Number(r.goal_id),
          name: r.name,
          status: r.status,
          allowsMinimum: routineAllowsMinimum(r)
        }));

      return {
        rangeDays,
        startDate,
        endDate: todayIso,
        today: todayIso,
        weekStartDate: weekStartIso,
        filters: {
          goalId: goalId === 'all' ? 'all' : Number(goalId),
          routineId: routineId === 'all' ? 'all' : Number(routineId),
          goals: goalRows.map((g) => ({
            id: Number(g.id),
            title: g.title,
            status: g.status,
            category: g.category
          })),
          routines: availableRoutines
        },
        summary,
        streaks,
        dailyHistory,
        goalProgress,
        insights,
        reflection: sanitizeReflection(reflectionRows[0], weekStartIso)
      };
    });
  }

  async function saveReflection({ userId, data }) {
    return db.withTransaction(async (tx) => {
      const userRows = await tx.query(
        `SELECT id, full_name, email, last_recovery_ack_date, timezone FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      const todayIso = getZonedDateAndMinutes(nowProvider(), userRows[0]?.timezone || 'UTC').isoDate;
      const weekStartIso = data.weekStartDate || getMondayOfWeek(todayIso);
      const existing = await tx.query(
        `SELECT id FROM weekly_reflections
         WHERE user_id = ? AND week_start_date = ?
         LIMIT 1
         FOR UPDATE`,
        [userId, weekStartIso]
      );

      if (existing.length > 0) {
        await tx.query(
          `UPDATE weekly_reflections
           SET went_well = ?, barriers = ?, schedule_realistic = ?, next_week_change = ?
           WHERE id = ? AND user_id = ?`,
          [
            data.wentWell,
            data.barriers,
            data.scheduleRealistic,
            data.nextWeekChange,
            existing[0].id,
            userId
          ]
        );
      } else {
        await tx.query(
          `INSERT INTO weekly_reflections
            (user_id, week_start_date, went_well, barriers, schedule_realistic, next_week_change)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            userId,
            weekStartIso,
            data.wentWell,
            data.barriers,
            data.scheduleRealistic,
            data.nextWeekChange
          ]
        );
      }

      const savedRows = await tx.query(
        `SELECT * FROM weekly_reflections
         WHERE user_id = ? AND week_start_date = ?
         LIMIT 1`,
        [userId, weekStartIso]
      );

      return {
        reflection: sanitizeReflection(savedRows[0], weekStartIso),
        message: 'Reflection saved for this week.'
      };
    });
  }

  return {
    getProgress,
    saveReflection
  };
}
