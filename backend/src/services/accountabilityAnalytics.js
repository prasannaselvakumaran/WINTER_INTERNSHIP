export const DISALLOWED_MINIMUM_VALUES = new Set([
  '',
  'none',
  'n/a',
  'na',
  'disabled',
  'not allowed',
  'no minimum',
  'false'
]);

const STREAK_MILESTONES = [3, 5, 10, 14, 21, 30, 60, 90];

export function normalizeIsoDate(val) {
  if (!val) return null;
  return val instanceof Date ? val.toISOString().slice(0, 10) : String(val).slice(0, 10);
}

/**
 * Determine whether a routine explicitly allows minimum-version completion to qualify.
 * Reads explicit allow_minimum/allowMinimum flag when present and requires a meaningful
 * non-disabled minimum_effort / minimumEffort definition.
 */
export function routineAllowsMinimum(routine) {
  if (!routine) return false;
  if (
    routine.allow_minimum === 0 ||
    routine.allow_minimum === false ||
    routine.allowMinimum === false
  ) {
    return false;
  }
  const effort = String(routine.minimum_effort ?? routine.minimumEffort ?? '')
    .trim()
    .toLowerCase();
  if (DISALLOWED_MINIMUM_VALUES.has(effort)) {
    return false;
  }
  return true;
}

/**
 * Return true when an occurrence counts as a qualifying completion for adherence and streaks.
 * Completed always qualifies; Minimum completed qualifies ONLY when its routine allows it.
 * Rescheduled, Partially completed, Skipped, Missed, Pending, and Upcoming never qualify.
 */
export function isQualifyingCompletion(occ, routine = null) {
  if (!occ) return false;
  if (occ.status === 'Completed') return true;
  if (occ.status === 'Minimum completed') {
    const resolvedRoutine =
      routine ||
      (occ.allow_minimum !== undefined || occ.minimum_effort !== undefined || occ.minimumEffort !== undefined
        ? occ
        : null);
    return routineAllowsMinimum(resolvedRoutine);
  }
  return false;
}

/**
 * Compute adherence percentage:
 * (Completed + Qualifying minimum-version completed) / Eligible scheduled commitments.
 * Eligible excludes Pending, Upcoming, and Rescheduled.
 * Never combines Skipped and Missed.
 */
export function computeSummaryAndAdherence(occurrences, routinesById = new Map()) {
  let completed = 0;
  let minimumCompleted = 0;
  let qualifyingMinimumCompleted = 0;
  let nonQualifyingMinimumCompleted = 0;
  let partiallyCompleted = 0;
  let skipped = 0;
  let missed = 0;
  let rescheduled = 0;
  let pending = 0;
  let upcoming = 0;

  for (const occ of occurrences) {
    if (occ.status === 'Completed') {
      completed += 1;
    } else if (occ.status === 'Minimum completed') {
      minimumCompleted += 1;
      const routine = routinesById.get(Number(occ.routine_id ?? occ.routineId)) || null;
      if (isQualifyingCompletion(occ, routine)) {
        qualifyingMinimumCompleted += 1;
      } else {
        nonQualifyingMinimumCompleted += 1;
      }
    } else if (occ.status === 'Partially completed') {
      partiallyCompleted += 1;
    } else if (occ.status === 'Skipped') {
      skipped += 1;
    } else if (occ.status === 'Missed') {
      missed += 1;
    } else if (occ.status === 'Rescheduled') {
      rescheduled += 1;
    } else if (occ.status === 'Pending') {
      pending += 1;
    } else if (occ.status === 'Upcoming') {
      upcoming += 1;
    }
  }

  const eligible =
    completed + minimumCompleted + partiallyCompleted + skipped + missed;
  const qualifyingTotal = completed + qualifyingMinimumCompleted;
  const adherencePct = eligible > 0 ? Math.round((qualifyingTotal / eligible) * 100) : 0;
  const totalScheduled = eligible + rescheduled + pending + upcoming;

  return {
    totalScheduled,
    completed,
    minimumCompleted,
    qualifyingMinimumCompleted,
    nonQualifyingMinimumCompleted,
    partiallyCompleted,
    skipped,
    missed,
    rescheduled,
    pending,
    upcoming,
    eligible,
    qualifyingTotal,
    adherencePct
  };
}

/**
 * Schedule-aware current & personal best streak calculations.
 * - Counts scheduled occurrence days <= todayIso only.
 * - Rest days and paused routine days (no occurrence on that date) do not break streaks.
 * - Rescheduled occurrences are never completions and do not advance streaks.
 * - Minimum completed qualifies only if routineAllowsMinimum is true.
 * - Missed occurrences break the streak.
 */
export function computeStreaks(historyRows, todayIso, routinesById = new Map()) {
  const byDate = new Map();
  for (const row of historyRows) {
    const date = normalizeIsoDate(row.scheduled_date ?? row.scheduledDate);
    if (!date || date > todayIso) continue;
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(row);
  }

  const sortedDatesAsc = Array.from(byDate.keys()).sort();
  let best = 0;
  let bestStart = null;
  let bestEnd = null;
  let running = 0;
  let runningStart = null;

  for (const date of sortedDatesAsc) {
    const rows = byDate.get(date);
    const hasMissed = rows.some((r) => r.status === 'Missed');
    const hasQualifying = rows.some((r) =>
      isQualifyingCompletion(r, routinesById.get(Number(r.routine_id ?? r.routineId)) || null)
    );

    if (hasMissed) {
      running = 0;
      runningStart = null;
    } else if (hasQualifying) {
      if (running === 0) runningStart = date;
      running += 1;
      if (running > best) {
        best = running;
        bestStart = runningStart;
        bestEnd = date;
      }
    }
  }

  let current = 0;
  let currentStart = null;
  let currentEnd = null;
  const sortedDatesDesc = [...sortedDatesAsc].reverse();
  for (const date of sortedDatesDesc) {
    const rows = byDate.get(date);
    const hasMissed = rows.some((r) => r.status === 'Missed');
    const hasQualifying = rows.some((r) =>
      isQualifyingCompletion(r, routinesById.get(Number(r.routine_id ?? r.routineId)) || null)
    );

    if (date === todayIso) {
      if (hasMissed) {
        current = 0;
        currentStart = null;
        currentEnd = null;
        break;
      }
      if (hasQualifying) {
        current += 1;
        currentStart = date;
        if (!currentEnd) currentEnd = date;
      }
      continue;
    }

    if (hasMissed) {
      break;
    }
    if (hasQualifying) {
      current += 1;
      currentStart = date;
      if (!currentEnd) currentEnd = date;
    }
  }

  const normalizedBest = Math.max(best, current);
  if (current >= best && current > 0) {
    bestStart = currentStart;
    bestEnd = currentEnd;
  }

  const reached = STREAK_MILESTONES.filter((m) => current >= m);
  const highestReached = reached.length > 0 ? reached[reached.length - 1] : null;
  const nextTarget = STREAK_MILESTONES.find((m) => m > current) || null;

  return {
    current,
    best: normalizedBest,
    active: current > 0,
    currentWindow: current > 0 ? { startDate: currentStart, endDate: currentEnd } : null,
    bestWindow: normalizedBest > 0 ? { startDate: bestStart, endDate: bestEnd } : null,
    milestoneReached: highestReached ? `${highestReached}-day milestone reached` : null,
    nextMilestone: nextTarget ? `Next: ${nextTarget}-day momentum` : '90+ day momentum sustained'
  };
}

/**
 * Roll over past unlogged scheduled commitments (Pending / Upcoming before todayIso) to Missed
 * while appending an immutable audit record in activity_history_events.
 */
export async function rolloverPastUnloggedOccurrences(tx, userId, todayIso) {
  const pastUnlogged = await tx.query(
    `SELECT id, routine_id, goal_id, status, scheduled_date
     FROM activity_occurrences
     WHERE user_id = ?
       AND scheduled_date < ?
       AND status IN ('Pending', 'Upcoming')`,
    [userId, todayIso]
  );

  for (const oldOcc of pastUnlogged) {
    await tx.query(
      `UPDATE activity_occurrences SET status = 'Missed' WHERE id = ? AND user_id = ?`,
      [oldOcc.id, userId]
    );
    await tx.query(
      `INSERT INTO activity_history_events
        (occurrence_id, routine_id, goal_id, user_id, event_type, previous_status, new_status, detail)
       VALUES (?, ?, ?, ?, 'auto_missed', ?, 'Missed', ?)`,
      [
        oldOcc.id,
        oldOcc.routine_id,
        oldOcc.goal_id,
        userId,
        oldOcc.status,
        `Unresolved on ${normalizeIsoDate(oldOcc.scheduled_date)}`
      ]
    );
  }
}
