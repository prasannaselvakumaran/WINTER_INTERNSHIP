import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

export function JoinCircleModal({
  open,
  submitting = false,
  serverError = '',
  onClose,
  onSubmit
}) {
  const [inviteCode, setInviteCode] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!open) return;
    setInviteCode('');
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

  function handleFormSubmit(e) {
    e.preventDefault();
    const cleaned = inviteCode.trim();
    if (cleaned.length < 4) {
      setValidationError('Enter a valid invitation code.');
      return;
    }
    setValidationError('');
    onSubmit(cleaned.toUpperCase());
  }

  const activeError = validationError || serverError;

  return (
    <div
      id="join-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-modal-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={() => !submitting && onClose()} />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 id="join-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            Join with invitation
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close join dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {activeError && <AlertBanner variant="error">{activeError}</AlertBanner>}

        <form id="join-form" onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="join-code" className="font-body text-label-md text-light-on-surface">
              Invitation code
            </label>
            <input
              id="join-code"
              type="text"
              required
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="e.g., GS-4829-DEEP"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
            Joining starts in private mode by default. Choose what you share afterwards under Privacy controls.
          </p>

          <footer className="flex items-center justify-end gap-gutter-sm">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting} loadingText="Joining…">
              Join circle
            </Button>
          </footer>
        </form>
      </article>
    </div>
  );
}
