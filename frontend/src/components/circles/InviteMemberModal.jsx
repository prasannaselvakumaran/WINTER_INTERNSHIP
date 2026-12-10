import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

export function InviteMemberModal({
  open,
  circle = null,
  submitting = false,
  serverError = '',
  sentMessage = '',
  onClose,
  onInvite,
  onCancelInvite
}) {
  const [email, setEmail] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!open) return;
    setEmail('');
    setValidationError('');
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open || !circle) return null;

  function handleSubmit(e) {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setValidationError('Enter a valid email address.');
      return;
    }
    setValidationError('');
    onInvite(cleaned);
    setEmail('');
  }

  const activeError = validationError || serverError;
  const pendingSent = circle.pendingSentInvitations || [];

  return (
    <div
      id="invite-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={() => !submitting && onClose()} />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg max-h-[90vh] overflow-y-auto">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 id="invite-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            Invite members
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close invite dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {activeError && <AlertBanner variant="error">{activeError}</AlertBanner>}
        {sentMessage && (
          <AlertBanner id="invite-sent-msg" variant="success">
            {sentMessage}
          </AlertBanner>
        )}

        <form id="invite-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="inv-email" className="font-body text-label-md text-light-on-surface">
              Email address
            </label>
            <input
              id="inv-email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="teammate@example.com"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          {circle.inviteCode && (
            <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant">Invite code:</span>
              <span id="circle-invite-code" className="font-mono text-mono-sm text-light-on-surface">
                {circle.inviteCode}
              </span>
            </div>
          )}

          <footer className="flex items-center justify-end gap-gutter-sm">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Close
            </Button>
            <Button type="submit" variant="primary" loading={submitting} loadingText="Sending…">
              Send invite
            </Button>
          </footer>
        </form>

        {pendingSent.length > 0 && (
          <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface">Pending invitations</span>
            <ul className="flex flex-col gap-gutter-xs">
              {pendingSent.map((inv) => (
                <li
                  key={inv.id}
                  className="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low text-body-sm"
                >
                  <span className="text-light-on-surface truncate">{inv.email}</span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onCancelInvite(inv.id)}
                    className="font-body text-label-sm text-light-error hover:underline shrink-0"
                  >
                    Cancel invite
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>
    </div>
  );
}
