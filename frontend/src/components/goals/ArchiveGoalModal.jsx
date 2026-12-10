import { useEffect } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

export function ArchiveGoalModal({
  goal,
  submitting = false,
  serverError = '',
  onClose,
  onConfirm
}) {
  useEffect(() => {
    if (!goal) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goal, submitting, onClose]);

  if (!goal) return null;

  return (
    <div
      id="archive-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
    >
      <div
        className="modal-backdrop fixed inset-0 bg-light-on-surface/40"
        onClick={() => !submitting && onClose()}
      />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-start gap-gutter-md">
          <span className="material-symbols-outlined text-title-md text-light-error shrink-0 mt-0.5" aria-hidden="true">
            archive
          </span>
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="archive-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
              Archive &ldquo;{goal.title}&rdquo;?
            </h2>
            <p id="archive-modal-desc" data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant">
              Archiving stops its routines from appearing on Today. Your past activity records remain preserved.
            </p>
          </div>
        </header>

        {serverError && <AlertBanner variant="error">{serverError}</AlertBanner>}

        <footer className="flex items-center justify-end gap-gutter-sm">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <button
            id="btn-confirm-archive"
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="px-gutter-xl py-gutter-sm rounded bg-light-error text-light-on-error font-body text-label-lg hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? 'Archiving…' : 'Archive'}
          </button>
        </footer>
      </article>
    </div>
  );
}
