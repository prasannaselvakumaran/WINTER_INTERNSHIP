import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { authApi } from '../api/authApi.js';
import { AuthShell } from '../layouts/AuthShell.jsx';
import { AlertBanner, Button, InputField, PasswordField } from '../design-system/index.js';
import { resolvePostLoginDestination } from '../utils/routing.js';
import { EMAIL_PATTERN } from '../utils/validation.js';

export function SignInPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [view, setView] = useState('signin');

  // Sign-in state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Forgot-password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotEmailError, setForgotEmailError] = useState('');
  const [forgotFormError, setForgotFormError] = useState('');
  const [forgotSuccessMessage, setForgotSuccessMessage] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);

  const signinEmailRef = useRef(null);
  const signinPasswordRef = useRef(null);
  const forgotEmailRef = useRef(null);

  useEffect(() => {
    document.title = 'Sign in — GoalSync';
  }, []);

  function handleEmailChange(e) {
    const nextValue = e.target.value;
    setEmail(nextValue);
    if (emailError && EMAIL_PATTERN.test(nextValue.trim())) {
      setEmailError('');
    }
    if (formError) setFormError('');
  }

  function handlePasswordChange(e) {
    const nextValue = e.target.value;
    setPassword(nextValue);
    if (passwordError && nextValue.length > 0) {
      setPasswordError('');
    }
    if (formError) setFormError('');
  }

  async function handleSignInSubmit(e) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    let firstInvalid = null;

    let nextEmailError = '';
    if (!trimmedEmail) {
      nextEmailError = 'Enter your email address.';
      firstInvalid = firstInvalid || signinEmailRef.current;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextEmailError = 'Enter a valid email address (e.g. name@domain.com).';
      firstInvalid = firstInvalid || signinEmailRef.current;
    }

    let nextPasswordError = '';
    if (!password) {
      nextPasswordError = 'Enter your password.';
      firstInvalid = firstInvalid || signinPasswordRef.current;
    }

    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (firstInvalid) {
      setFormError('Check the highlighted fields and try again.');
      firstInvalid.focus();
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      const authenticatedUser = await login({ email: trimmedEmail, password });
      const destination = resolvePostLoginDestination(authenticatedUser, location.state?.from);
      navigate(destination, { replace: true });
    } catch (err) {
      if (err?.fields) {
        if (err.fields.email) setEmailError(err.fields.email);
        if (err.fields.password) setPasswordError(err.fields.password);
      }
      setFormError(err?.message || 'Unable to sign in right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleOpenForgot() {
    setForgotEmail(email.trim());
    setForgotEmailError('');
    setForgotFormError('');
    setForgotSuccessMessage('');
    setView('forgot');
    window.requestAnimationFrame(() => {
      forgotEmailRef.current?.focus();
    });
  }

  function handleBackToSignIn() {
    setView('signin');
    window.requestAnimationFrame(() => {
      signinEmailRef.current?.focus();
    });
  }

  async function handleForgotSubmit(e) {
    e.preventDefault();
    const trimmed = forgotEmail.trim();
    if (!trimmed || !EMAIL_PATTERN.test(trimmed)) {
      setForgotEmailError('Enter a valid email address.');
      setForgotSuccessMessage('');
      forgotEmailRef.current?.focus();
      return;
    }

    setForgotEmailError('');
    setForgotFormError('');
    setForgotSuccessMessage('');
    setForgotSubmitting(true);

    try {
      const result = await authApi.requestPasswordReset({ email: trimmed });
      setForgotSuccessMessage(
        result?.message || `If an account exists for ${trimmed}, a reset link has been sent.`
      );
    } catch (err) {
      if (err?.fields?.email) {
        setForgotEmailError(err.fields.email);
      } else {
        setForgotFormError(err?.message || 'Unable to send reset link right now. Please try again.');
      }
    } finally {
      setForgotSubmitting(false);
    }
  }

  return (
    <AuthShell>
      {view === 'signin' ? (
        <section id="view-signin" aria-labelledby="signin-heading" className="flex flex-col gap-gutter-xl">
          <header className="flex flex-col gap-gutter-xs">
            <h1
              id="signin-heading"
              data-design-text-token="headline-md"
              className="font-headline text-headline-md text-light-on-surface text-balance"
            >
              Sign in to your account
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-light-on-surface-variant text-pretty"
            >
              Enter your email and password to continue.
            </p>
          </header>

          {formError && (
            <AlertBanner id="signin-form-error" variant="error">
              {formError}
            </AlertBanner>
          )}

          <form id="signin-form" onSubmit={handleSignInSubmit} noValidate className="flex flex-col gap-gutter-lg">
            <InputField
              ref={signinEmailRef}
              id="signin-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChange={handleEmailChange}
              error={emailError}
              required
            />

            <PasswordField
              ref={signinPasswordRef}
              id="signin-password"
              name="password"
              autoComplete="current-password"
              label="Password"
              placeholder="Enter your password"
              value={password}
              onChange={handlePasswordChange}
              error={passwordError}
              required
              rightAction={
                <Button id="btn-open-forgot" variant="tertiary" onClick={handleOpenForgot}>
                  <span data-design-text-token="label-md">Forgot password?</span>
                </Button>
              }
            />

            <Button
              id="signin-submit"
              type="submit"
              variant="primary"
              fullWidth
              loading={submitting}
              loadingText="Signing in…"
            >
              <span data-design-text-token="label-lg">Sign in</span>
            </Button>
          </form>

          <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-center gap-gutter-xs flex-wrap">
            <span data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant">
              New to GoalSync?
            </span>
            <Link
              to="/create-account"
              data-component-id="button-tertiary"
              data-component-type="button"
              data-component-variant="tertiary"
              className="font-body text-label-lg text-light-primary hover:underline rounded px-gutter-xs py-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span data-design-text-token="label-lg">Create an account</span>
            </Link>
          </footer>
        </section>
      ) : (
        <section id="view-forgot" aria-labelledby="forgot-heading" className="flex flex-col gap-gutter-xl">
          <header className="flex flex-col gap-gutter-xs">
            <h1
              id="forgot-heading"
              data-design-text-token="headline-md"
              className="font-headline text-headline-md text-light-on-surface text-balance"
            >
              Reset your password
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-light-on-surface-variant text-pretty"
            >
              Enter your account email and we will send a reset link.
            </p>
          </header>

          {forgotSuccessMessage && (
            <AlertBanner id="forgot-success-banner" variant="success">
              {forgotSuccessMessage}
            </AlertBanner>
          )}

          {forgotFormError && (
            <AlertBanner id="forgot-form-error" variant="error">
              {forgotFormError}
            </AlertBanner>
          )}

          <form id="forgot-form" onSubmit={handleForgotSubmit} noValidate className="flex flex-col gap-gutter-lg">
            <InputField
              ref={forgotEmailRef}
              id="forgot-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              label="Email"
              placeholder="you@example.com"
              value={forgotEmail}
              onChange={(e) => {
                setForgotEmail(e.target.value);
                if (forgotEmailError && EMAIL_PATTERN.test(e.target.value.trim())) {
                  setForgotEmailError('');
                }
                if (forgotFormError) setForgotFormError('');
              }}
              error={forgotEmailError}
              required
            />

            <Button
              id="forgot-submit"
              type="submit"
              variant="primary"
              fullWidth
              loading={forgotSubmitting}
              loadingText="Sending…"
            >
              <span data-design-text-token="label-lg">Send reset link</span>
            </Button>
          </form>

          <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-center">
            <Button
              id="btn-back-signin-from-forgot"
              variant="tertiary"
              onClick={handleBackToSignIn}
              className="inline-flex items-center gap-gutter-xs text-label-lg px-gutter-sm"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                arrow_back
              </span>
              <span data-design-text-token="label-lg">Back to sign in</span>
            </Button>
          </footer>
        </section>
      )}
    </AuthShell>
  );
}
