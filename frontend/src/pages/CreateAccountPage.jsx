import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthShell } from '../layouts/AuthShell.jsx';
import { AlertBanner, Button, InputField, PasswordField } from '../design-system/index.js';
import { EMAIL_PATTERN, evaluatePassword } from '../utils/validation.js';

function PasswordRequirementsHint({ password }) {
  const { hasMinLength, hasLetter, hasNumber, strength } = evaluatePassword(password);

  if (!password) {
    return <span>Use at least 8 characters with at least one letter and one number.</span>;
  }

  const strengthColor =
    strength === 'Strong'
      ? 'text-light-success'
      : strength === 'Good'
        ? 'text-light-primary'
        : 'text-light-error';

  const items = [
    { label: '8+ characters', met: hasMinLength },
    { label: 'Letter', met: hasLetter },
    { label: 'Number', met: hasNumber }
  ];

  return (
    <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
      <div className="flex items-center justify-between gap-gutter-sm">
        <span className="font-body text-body-sm text-light-on-surface-variant">
          Password strength
        </span>
        <span className={`font-body text-label-sm ${strengthColor}`}>{strength}</span>
      </div>
      <div className="flex flex-wrap items-center gap-gutter-sm">
        {items.map((item) => (
          <span
            key={item.label}
            className={`inline-flex items-center gap-gutter-xs font-body text-label-sm ${
              item.met ? 'text-light-success' : 'text-light-on-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
              {item.met ? 'check_circle' : 'radio_button_unchecked'}
            </span>
            <span>{item.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function CreateAccountPage() {
  const { register, logout, clearJustRegistered } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [formError, setFormError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [createdUser, setCreatedUser] = useState(null);

  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    document.title = 'Create account — GoalSync';
    return () => {
      clearJustRegistered();
    };
  }, [clearJustRegistered]);

  useEffect(() => {
    if (!createdUser) return undefined;
    const timerId = window.setTimeout(() => {
      clearJustRegistered();
      navigate('/onboarding', { replace: true });
    }, 900);
    return () => window.clearTimeout(timerId);
  }, [createdUser, clearJustRegistered, navigate]);

  function handleNameChange(e) {
    const val = e.target.value;
    setFullName(val);
    if (nameError && val.trim().length > 0) setNameError('');
    if (formError) setFormError('');
  }

  function handleEmailChange(e) {
    const val = e.target.value;
    setEmail(val);
    if (emailError && EMAIL_PATTERN.test(val.trim())) setEmailError('');
    if (formError) setFormError('');
  }

  function handlePasswordChange(e) {
    const val = e.target.value;
    setPassword(val);
    if (passwordError && evaluatePassword(val).meetsMinimum) setPasswordError('');
    if (confirmError && confirmPassword === val) setConfirmError('');
    if (formError) setFormError('');
  }

  function handleConfirmChange(e) {
    const val = e.target.value;
    setConfirmPassword(val);
    if (confirmError && val === password) setConfirmError('');
    if (formError) setFormError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    let firstInvalid = null;

    let nextNameError = '';
    if (!trimmedName) {
      nextNameError = 'Enter your full name.';
      firstInvalid = firstInvalid || nameRef.current;
    }

    let nextEmailError = '';
    if (!trimmedEmail) {
      nextEmailError = 'Enter your email address.';
      firstInvalid = firstInvalid || emailRef.current;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextEmailError = 'Enter a valid email address (e.g. name@domain.com).';
      firstInvalid = firstInvalid || emailRef.current;
    }

    let nextPasswordError = '';
    if (!password) {
      nextPasswordError = 'Create a password.';
      firstInvalid = firstInvalid || passwordRef.current;
    } else if (!evaluatePassword(password).meetsMinimum) {
      nextPasswordError = 'Use at least 8 characters with at least one letter and one number.';
      firstInvalid = firstInvalid || passwordRef.current;
    }

    let nextConfirmError = '';
    if (!confirmPassword) {
      nextConfirmError = 'Confirm your password.';
      firstInvalid = firstInvalid || confirmRef.current;
    } else if (confirmPassword !== password) {
      nextConfirmError = 'Passwords do not match.';
      firstInvalid = firstInvalid || confirmRef.current;
    }

    setNameError(nextNameError);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setConfirmError(nextConfirmError);

    if (firstInvalid) {
      setFormError('Check the highlighted fields and try again.');
      firstInvalid.focus();
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      const user = await register({
        fullName: trimmedName,
        email: trimmedEmail,
        password,
        confirmPassword
      });
      setCreatedUser(user);
    } catch (err) {
      if (err?.fields) {
        if (err.fields.fullName) setNameError(err.fields.fullName);
        if (err.fields.email) setEmailError(err.fields.email);
        if (err.fields.password) setPasswordError(err.fields.password);
        if (err.fields.confirmPassword) setConfirmError(err.fields.confirmPassword);
      }
      setFormError(err?.message || 'Unable to create your account right now. Please try again.');
      if (err?.fields?.email) {
        emailRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleContinueToOnboarding() {
    clearJustRegistered();
    navigate('/onboarding', { replace: true });
  }

  async function handleGoToSignIn() {
    await logout();
    navigate('/sign-in', { replace: true });
  }

  return (
    <AuthShell>
      {!createdUser ? (
        <section id="view-register" aria-labelledby="register-heading" className="flex flex-col gap-gutter-xl">
          <header className="flex flex-col gap-gutter-xs">
            <h1
              id="register-heading"
              data-design-text-token="headline-md"
              className="font-headline text-headline-md text-light-on-surface text-balance"
            >
              Create your account
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-light-on-surface-variant text-pretty"
            >
              Only the essentials to get started.
            </p>
          </header>

          {formError && (
            <AlertBanner id="reg-form-error" variant="error">
              {formError}
            </AlertBanner>
          )}

          <form id="register-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-lg">
            <InputField
              ref={nameRef}
              id="reg-name"
              name="fullName"
              type="text"
              autoComplete="name"
              label="Full name"
              placeholder="Alex Rivera"
              value={fullName}
              onChange={handleNameChange}
              error={nameError}
              required
            />

            <InputField
              ref={emailRef}
              id="reg-email"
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
              ref={passwordRef}
              id="reg-password"
              name="password"
              autoComplete="new-password"
              label="Password"
              placeholder="At least 8 characters"
              toggleLabelTarget="password"
              value={password}
              onChange={handlePasswordChange}
              hint={<PasswordRequirementsHint password={password} />}
              error={passwordError}
              required
            />

            <PasswordField
              ref={confirmRef}
              id="reg-confirm"
              name="confirmPassword"
              autoComplete="new-password"
              label="Confirm password"
              placeholder="Re-enter your password"
              toggleLabelTarget="confirm password"
              value={confirmPassword}
              onChange={handleConfirmChange}
              hint="Must match the password above."
              error={confirmError}
              required
            />

            <Button
              id="reg-submit"
              type="submit"
              variant="primary"
              fullWidth
              loading={submitting}
              loadingText="Creating account…"
            >
              <span data-design-text-token="label-lg">Create account</span>
            </Button>
          </form>

          <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-center gap-gutter-xs flex-wrap">
            <span data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant">
              Already have an account?
            </span>
            <Link
              to="/sign-in"
              data-component-id="button-tertiary"
              data-component-type="button"
              data-component-variant="tertiary"
              className="font-body text-label-lg text-light-primary hover:underline rounded px-gutter-xs py-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span data-design-text-token="label-lg">Sign in</span>
            </Link>
          </footer>
        </section>
      ) : (
        <section id="view-reg-success" aria-labelledby="reg-success-heading" className="flex flex-col gap-gutter-xl">
          <div
            role="status"
            data-component-id="alert-success"
            data-component-type="alert"
            data-component-variant="success"
            className="flex items-start gap-gutter-md p-gutter-md rounded bg-light-success-container text-light-on-success-container border border-light-success/20"
          >
            <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
              check_circle
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <h1
                id="reg-success-heading"
                data-design-text-token="title-md"
                className="font-headline text-title-md text-light-on-success-container"
              >
                Account created
              </h1>
              <p
                id="reg-success-note"
                data-design-text-token="body-md"
                className="font-body text-body-md text-light-on-success-container"
              >
                Welcome, {createdUser.fullName}. Redirecting you to set up your first goal…
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <Button
              type="button"
              variant="primary"
              fullWidth
              onClick={handleContinueToOnboarding}
              data-component-id="button-with-icon"
              data-component-variant="with-icon"
            >
              <span data-design-text-token="label-lg">Continue to onboarding</span>
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                arrow_forward
              </span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={handleGoToSignIn}
            >
              <span data-design-text-token="label-lg">Go to sign in</span>
            </Button>
          </div>
        </section>
      )}
    </AuthShell>
  );
}
