import { Router } from 'express';

export function createProgressRoutes({ progressController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  router.get('/', progressController.getProgress);
  router.post('/reflection', progressController.saveReflection);
  router.put('/reflection', progressController.saveReflection);

  return router;
}
