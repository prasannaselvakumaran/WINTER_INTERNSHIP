import { AppError } from '../utils/AppError.js';

export function createGoalsController({ goalsService }) {
  async function list(req, res, next) {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : null;
      const includeDetails = req.query.include === 'details';
      const goals = includeDetails
        ? await goalsService.listGoalsWorkspace({ userId: req.user.id, status })
        : await goalsService.listGoals({ userId: req.user.id, status });
      return res.status(200).json({ goals });
    } catch (err) {
      return next(err);
    }
  }

  async function getById(req, res, next) {
    try {
      const goalId = Number(req.params.id);
      if (!Number.isInteger(goalId) || goalId <= 0) {
        return next(new AppError(400, 'Invalid goal identifier.', 'INVALID_ID'));
      }
      const goal = await goalsService.getGoalById({ userId: req.user.id, goalId });
      return res.status(200).json({ goal });
    } catch (err) {
      return next(err);
    }
  }

  async function create(req, res, next) {
    try {
      const goal = await goalsService.createGoal({
        userId: req.user.id,
        data: req.validatedBody
      });
      return res.status(201).json({ goal });
    } catch (err) {
      return next(err);
    }
  }

  async function update(req, res, next) {
    try {
      const goalId = Number(req.params.id);
      if (!Number.isInteger(goalId) || goalId <= 0) {
        return next(new AppError(400, 'Invalid goal identifier.', 'INVALID_ID'));
      }
      const goal = await goalsService.updateGoal({
        userId: req.user.id,
        goalId,
        data: req.validatedBody,
        userTimezone: req.user.timezone || 'UTC'
      });
      return res.status(200).json({ goal });
    } catch (err) {
      return next(err);
    }
  }

  return { list, getById, create, update };
}
