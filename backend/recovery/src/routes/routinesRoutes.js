import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import { routineCreateSchema, routineUpdateSchema } from '../validators/goalsValidators.js';

export function createRoutinesRoutes({ routinesController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  router.get('/', routinesController.list);
  router.post('/', validateBody(routineCreateSchema), routinesController.create);
  router.patch('/:id', validateBody(routineUpdateSchema), routinesController.update);

  return router;
}
