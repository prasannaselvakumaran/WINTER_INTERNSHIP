import { useEffect, useState } from 'react';
import { AlertBanner, Button, PasswordField } from '../../design-system/index.js';

export function DeleteAccountModal({
  open,
  submitting = false,
  serverError = '',
  onClose,
  onConfirm
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmationText, setConfirmationText] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!open) return;
    setCurrentPassword('');
    setConfirmationText('');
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

  if (!open) return null;

  function handleSubmit(e) {
    e.preventDefault();
    if (!currentPassword) {
      setValidationError('Enter your current password to confirm account deletion.');
      return;
    }
    if (confirmationText.trim() !== 'DELETE') {
      setValidationError('Type DELETE in all caps to confirm permanent deletion.');
      return;
    }
    setValidationError('');
    onConfirm({
      currentPassword,
      confirmationText: confirmationText.trim()
    });
  }

  const activeError = validationError || serverError;

  return (
    <div
      id="delete-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={() => !submitting && onClose()} />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-start gap-gutter-md">
          <span className="material-symbols-outlined text-title-md text-light-error shrink-0 mt-0.5" aria-hidden="true">
            warning
          </span>
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="delete-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
              Delete your account?
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              This permanently deletes your goals, routines, check-in history, and reflections, removes you from circles, and immediately revokes all active sessions. This cannot be undone.
            </p>
          </div>
        </header>

        {activeError && <AlertBanner variant="error">{activeError}</AlertBanner>}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <PasswordField
            id="del-password"
            name="delPassword"
            label="Current password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (validationError) setValidationError('');
            }}
            placeholder="Re-enter your current password"
            required
          />

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="del-confirm" className="font-body text-label-md text-light-on-surface">
              Type <span className="font-mono">DELETE</span> to confirm
            </label>
            <input
              id="del-confirm"
              type="text"
              value={confirmationText}
              onChange={(e) => {
                setConfirmationText(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="DELETE"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-sm text-light-on-surface focus:border-light-error focus:ring-2 focus:ring-light-error/20 focus:outline-none"
            />
          </div>

          <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <Button id="btn-cancel-delete" variant="secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <button
              id="btn-confirm-delete"
              type="submit"
              disabled={submitting}
              className="px-gutter-xl py-gutter-sm rounded bg-light-error text-light-on-error font-body text-label-lg hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? 'Deleting…' : 'Confirm deletion'}
            </button>
          </footer>
        </form>
      </article>
    </div>
  );
}
