import { AppError } from '../utils/AppError.js';

export function createRoutinesController({ routinesService }) {
  async function list(req, res, next) {
    try {
      const goalId = req.query.goalId ? Number(req.query.goalId) : null;
      if (req.query.goalId && (!Number.isInteger(goalId) || goalId <= 0)) {
        return next(new AppError(400, 'Invalid goalId query parameter.', 'INVALID_ID'));
      }
      const routines = await routinesService.listRoutines({ userId: req.user.id, goalId });
      return res.status(200).json({ routines });
    } catch (err) {
      return next(err);
    }
  }

  async function create(req, res, next) {
    try {
      const { goalId, ...routineData } = req.validatedBody;
      const routine = await routinesService.createRoutine({
        userId: req.user.id,
        goalId,
        data: routineData,
        userTimezone: req.user.timezone || 'UTC'
      });
      return res.status(201).json({ routine });
    } catch (err) {
      return next(err);
    }
  }

  async function update(req, res, next) {
    try {
      const routineId = Number(req.params.id);
      if (!Number.isInteger(routineId) || routineId <= 0) {
        return next(new AppError(400, 'Invalid routine identifier.', 'INVALID_ID'));
      }
      const routine = await routinesService.updateRoutine({
        userId: req.user.id,
        routineId,
        data: req.validatedBody,
        userTimezone: req.user.timezone || 'UTC'
      });
      return res.status(200).json({ routine });
    } catch (err) {
      return next(err);
    }
  }

  return { list, create, update };
}
