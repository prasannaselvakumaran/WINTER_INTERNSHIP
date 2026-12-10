import { AppError } from '../utils/AppError.js';
import { sanitizeUser } from './authService.js';

export function createOnboardingService({ db, goalsService, routinesService }) {
  async function completeOnboarding({ userId, goal, routine }) {
    return db.withTransaction(async (tx) => {
      const userRows = await tx.query(
        `SELECT id, full_name, email, role, status, onboarding_completed, timezone, date_format
         FROM users
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [userId]
      );

      const userRow = userRows[0];
      if (!userRow || userRow.status !== 'Active') {
        throw new AppError(404, 'User account not found.', 'USER_NOT_FOUND');
      }

      if (Boolean(userRow.onboarding_completed)) {
        throw new AppError(
          409,
          'Onboarding has already been completed for this account.',
          'ALREADY_ONBOARDED'
        );
      }

      const createdGoal = await goalsService.createGoal({ userId, data: goal }, tx);
      const createdRoutine = await routinesService.createRoutine(
        { userId, goalId: createdGoal.id, data: routine, userTimezone: userRow.timezone || 'UTC' },
        tx
      );

      await tx.query('UPDATE users SET onboarding_completed = TRUE WHERE id = ?', [userId]);

      return {
        user: sanitizeUser({ ...userRow, onboarding_completed: 1 }),
        goal: createdGoal,
        routine: createdRoutine
      };
    });
  }

  return {
    completeOnboarding
  };
}
