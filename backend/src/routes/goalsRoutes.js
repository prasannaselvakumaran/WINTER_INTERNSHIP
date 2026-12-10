import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import { goalCreateSchema, goalUpdateSchema } from '../validators/goalsValidators.js';

export function createGoalsRoutes({ goalsController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  router.get('/', goalsController.list);
  router.get('/:id', goalsController.getById);
  router.post('/', validateBody(goalCreateSchema), goalsController.create);
  router.patch('/:id', validateBody(goalUpdateSchema), goalsController.update);

  return router;
}
