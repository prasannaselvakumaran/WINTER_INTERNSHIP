import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';

export function createAuthMiddleware({ authService, config }) {
  async function authenticate(req, res, next) {
    try {
      const token = req.cookies?.[config.auth.cookieName];
      if (!token) {
        return next(new AppError(401, 'Authentication required. Please sign in.', 'UNAUTHENTICATED'));
      }

      let payload;
      try {
        payload = jwt.verify(token, config.auth.jwtSecret);
      } catch {
        res.clearCookie(config.auth.cookieName, {
          httpOnly: true,
          sameSite: 'lax',
          secure: config.isProduction,
          path: '/'
        });
        return next(new AppError(401, 'Your session has expired. Please sign in again.', 'INVALID_SESSION'));
      }

      const userId = Number(payload?.sub);
      const jti = payload?.jti;
      if (!Number.isInteger(userId) || userId <= 0 || typeof jti !== 'string' || !jti) {
        return next(new AppError(401, 'Invalid session token. Please sign in again.', 'INVALID_SESSION'));
      }

      const sessionResult = await authService.getAuthenticatedUser({ userId, jti });
      if (!sessionResult) {
        res.clearCookie(config.auth.cookieName, {
          httpOnly: true,
          sameSite: 'lax',
          secure: config.isProduction,
          path: '/'
        });
        return next(new AppError(401, 'Session is no longer active. Please sign in again.', 'SESSION_REVOKED'));
      }

      if (sessionResult.blockedStatus) {
        res.clearCookie(config.auth.cookieName, {
          httpOnly: true,
          sameSite: 'lax',
          secure: config.isProduction,
          path: '/'
        });
        return next(
          new AppError(
            403,
            'Your account is not active. Please contact support.',
            'ACCOUNT_INACTIVE'
          )
        );
      }

      req.user = sessionResult.user;
      req.sessionJti = jti;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  function requireRole(...allowedRoles) {
    return (req, res, next) => {
      if (!req.user) {
        return next(new AppError(401, 'Authentication required.', 'UNAUTHENTICATED'));
      }
      if (!allowedRoles.includes(req.user.role)) {
        return next(
          new AppError(403, 'You do not have permission to access this resource.', 'FORBIDDEN')
        );
      }
      return next();
    };
  }

  return { authenticate, requireRole };
}
