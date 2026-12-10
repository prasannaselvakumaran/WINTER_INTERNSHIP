import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { createAuthService } from './services/authService.js';
import { createGoalsService } from './services/goalsService.js';
import { createRoutinesService } from './services/routinesService.js';
import { createOnboardingService } from './services/onboardingService.js';
import { createTodayService } from './services/todayService.js';
import { createProgressService } from './services/progressService.js';
import { createCirclesService } from './services/circlesService.js';
import { createProfileService } from './services/profileService.js';
import { createAdminService } from './services/adminService.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createAuthController } from './controllers/authController.js';
import { createGoalsController } from './controllers/goalsController.js';
import { createRoutinesController } from './controllers/routinesController.js';
import { createOnboardingController } from './controllers/onboardingController.js';
import { createTodayController } from './controllers/todayController.js';
import { createProgressController } from './controllers/progressController.js';
import { createCirclesController } from './controllers/circlesController.js';
import { createProfileController } from './controllers/profileController.js';
import { createAdminController } from './controllers/adminController.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createGoalsRoutes } from './routes/goalsRoutes.js';
import { createRoutinesRoutes } from './routes/routinesRoutes.js';
import { createOnboardingRoutes } from './routes/onboardingRoutes.js';
import { createTodayRoutes } from './routes/todayRoutes.js';
import { createProgressRoutes } from './routes/progressRoutes.js';
import { createCirclesRoutes } from './routes/circlesRoutes.js';
import { createProfileRoutes } from './routes/profileRoutes.js';
import { createAdminRoutes } from './routes/adminRoutes.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';

const frontendDistPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'frontend',
  'dist'
);

export function createApp({ db, config, nowProvider = () => new Date() }) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const authService = createAuthService({ db, config });
  const goalsService = createGoalsService({ db, nowProvider });
  const routinesService = createRoutinesService({ db, nowProvider });
  const onboardingService = createOnboardingService({ db, goalsService, routinesService });
  const todayService = createTodayService({ db, nowProvider });
  const progressService = createProgressService({ db, nowProvider });
  const circlesService = createCirclesService({ db, nowProvider });
  const profileService = createProfileService({ db, config });
  const adminService = createAdminService({ db, nowProvider });

  const authMiddleware = createAuthMiddleware({ authService, config });
  const authController = createAuthController({ authService, config });
  const goalsController = createGoalsController({ goalsService });
  const routinesController = createRoutinesController({ routinesService });
  const onboardingController = createOnboardingController({ onboardingService });
  const todayController = createTodayController({ todayService });
  const progressController = createProgressController({ progressService });
  const circlesController = createCirclesController({ circlesService });
  const profileController = createProfileController({ profileService, config });
  const adminController = createAdminController({ adminService });

  app.get('/api/health', async (req, res, next) => {
    try {
      await db.healthCheck();
      res.status(200).json({ status: 'ok', database: 'connected' });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', createAuthRoutes({ authController, authMiddleware, config }));
  app.use('/api/goals', createGoalsRoutes({ goalsController, authMiddleware }));
  app.use('/api/routines', createRoutinesRoutes({ routinesController, authMiddleware }));
  app.use('/api/onboarding', createOnboardingRoutes({ onboardingController, authMiddleware }));
  app.use('/api/progress', createProgressRoutes({ progressController, authMiddleware }));
  app.use('/api/circles', createCirclesRoutes({ circlesController, authMiddleware }));
  app.use('/api/profile', createProfileRoutes({ profileController, authMiddleware }));
  app.use('/api/admin', createAdminRoutes({ adminController, authMiddleware }));
  app.use('/api', createTodayRoutes({ todayController, authMiddleware }));

  // Protected workspace context route (verifies authenticated session from server)
  app.get('/api/workspace/context', authMiddleware.authenticate, (req, res) => {
    res.status(200).json({
      user: req.user,
      authenticated: true
    });
  });

  if (config.isProduction) {
    app.use(express.static(frontendDistPath));
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        return next();
      }

      return res.sendFile(path.join(frontendDistPath, 'index.html'), (err) => {
        if (err) next(err);
      });
    });
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(config));

  return app;
}
