import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

export function AdminConfirmModal({
  open,
  title,
  description,
  targetLabel = '',
  confirmLabel = 'Confirm & log',
  confirmTone = 'primary',
  extraCheckboxLabel = '',
  extraChecked = false,
  onExtraCheckedChange,
  submitting = false,
  serverError = '',
  onClose,
  onConfirm
}) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!open) return;
    setReason('');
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
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setValidationError('Enter an audit reason (at least 3 characters).');
      return;
    }
    setValidationError('');
    onConfirm({ reason: trimmed, extraChecked });
  }

  const activeError = validationError || serverError;

  return (
    <div
      id="confirm-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={() => !submitting && onClose()} />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex flex-col gap-gutter-xs">
          <h2 id="confirm-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            {title || 'Confirm administrative action'}
          </h2>
          {targetLabel && (
            <p className="font-body text-label-md text-light-on-surface">
              Target: {targetLabel}
            </p>
          )}
          {description && (
            <p className="font-body text-body-md text-light-on-surface-variant">
              {description}
            </p>
          )}
        </header>

        {activeError && <AlertBanner variant="error">{activeError}</AlertBanner>}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="confirm-reason" className="font-body text-label-md text-light-on-surface">
              Audit reason (required)
            </label>
            <textarea
              id="confirm-reason"
              name="confirmReason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="Document why this administrative action is being recorded"
              className="w-full rounded border border-light-outline bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              required
            />
          </div>

          {extraCheckboxLabel && (
            <label className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={extraChecked}
                onChange={(e) => onExtraCheckedChange?.(e.target.checked)}
                className="mt-1 rounded border-light-outline text-light-primary focus:ring-light-primary"
              />
              <span>{extraCheckboxLabel}</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={confirmTone === 'danger' ? 'danger' : 'primary'}
              disabled={submitting}
            >
              {submitting ? 'Recording...' : confirmLabel}
            </Button>
          </div>
        </form>
      </article>
    </div>
  );
}
