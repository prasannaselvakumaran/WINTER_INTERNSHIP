import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { validateBody } from '../middleware/validate.js';
import { PASSWORD_REQUIREMENT_REGEX } from '../utils/password.js';

const registerSchema = z
  .object({
    fullName: z
      .string({ required_error: 'Enter your full name.' })
      .trim()
      .min(1, 'Enter your full name.')
      .max(120, 'Full name must be 120 characters or fewer.'),
    email: z
      .string({ required_error: 'Enter your email address.' })
      .trim()
      .min(1, 'Enter your email address.')
      .email('Enter a valid email address (e.g. name@domain.com).')
      .max(255, 'Email address must be 255 characters or fewer.'),
    password: z
      .string({ required_error: 'Create a password.' })
      .min(1, 'Create a password.')
      .max(128, 'Password must be 128 characters or fewer.')
      .regex(
        PASSWORD_REQUIREMENT_REGEX,
        'Use at least 8 characters with at least one letter and one number.'
      ),
    confirmPassword: z
      .string({ required_error: 'Confirm your password.' })
      .min(1, 'Confirm your password.')
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.'
  });

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Enter your email address.' })
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address (e.g. name@domain.com).'),
  password: z
    .string({ required_error: 'Enter your password.' })
    .min(1, 'Enter your password.')
});

const forgotPasswordSchema = z.object({
  email: z
    .string({ required_error: 'Enter a valid email address.' })
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.')
});

export function createAuthRoutes({ authController, authMiddleware, config }) {
  const router = Router();

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => config.nodeEnv === 'test',
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please wait a few minutes and try again.'
      }
    }
  });

  router.post('/register', authLimiter, validateBody(registerSchema), authController.register);
  router.post('/login', authLimiter, validateBody(loginSchema), authController.login);
  router.post(
    '/forgot-password',
    authLimiter,
    validateBody(forgotPasswordSchema),
    authController.forgotPassword
  );
  router.get('/me', authMiddleware.authenticate, authController.me);
  router.post('/logout', authMiddleware.authenticate, authController.logout);

  return router;
}
