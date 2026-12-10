export function createAuthController({ authService, config }) {
  function setSessionCookie(res, token, maxAgeMs) {
    res.cookie(config.auth.cookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
      maxAge: maxAgeMs,
      path: '/'
    });
  }

  function clearSessionCookie(res) {
    res.clearCookie(config.auth.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
      path: '/'
    });
  }

  async function register(req, res, next) {
    try {
      const { fullName, email, password } = req.validatedBody;
      const result = await authService.register({
        fullName,
        email,
        password,
        userAgent: req.get('user-agent'),
        ipAddress: req.ip
      });

      setSessionCookie(res, result.token, result.maxAgeMs);

      return res.status(201).json({
        user: result.user
      });
    } catch (err) {
      return next(err);
    }
  }

  async function login(req, res, next) {
    try {
      const { email, password } = req.validatedBody;
      const result = await authService.login({
        email,
        password,
        userAgent: req.get('user-agent'),
        ipAddress: req.ip
      });

      setSessionCookie(res, result.token, result.maxAgeMs);

      return res.status(200).json({
        user: result.user
      });
    } catch (err) {
      return next(err);
    }
  }

  async function me(req, res) {
    return res.status(200).json({
      user: req.user
    });
  }

  async function logout(req, res, next) {
    try {
      await authService.logout({ jti: req.sessionJti });
      clearSessionCookie(res);
      return res.status(200).json({ ok: true });
    } catch (err) {
      return next(err);
    }
  }

  async function forgotPassword(req, res, next) {
    try {
      const { email } = req.validatedBody;
      const result = await authService.requestPasswordReset({ email });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  }

  return {
    register,
    login,
    me,
    logout,
    forgotPassword
  };
}
