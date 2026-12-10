import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

const REPORT_REASONS = [
  'Spam or promotional links',
  'Harassment or disrespectful behaviour',
  'Unsafe or misleading challenge rules',
  'Privacy boundary violation',
  'Other concern'
];

export function ReportCircleModal({
  open,
  circle = null,
  submitting = false,
  serverError = '',
  sentMessage = '',
  onClose,
  onSubmit
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [reportedUserId, setReportedUserId] = useState('');
  const [details, setDetails] = useState('');

  useEffect(() => {
    if (!open) return;
    setReason(REPORT_REASONS[0]);
    setReportedUserId('');
    setDetails('');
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

  const otherMembers = (circle.members || []).filter((m) => !m.isSelf);

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({
      reason,
      reportedUserId: reportedUserId ? Number(reportedUserId) : null,
      details: details.trim() || null
    });
  }

  return (
    <div
      id="report-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={() => !submitting && onClose()} />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 id="report-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            Report inappropriate behaviour
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close report dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {serverError && <AlertBanner variant="error">{serverError}</AlertBanner>}
        {sentMessage && (
          <AlertBanner id="report-sent-msg" variant="success">
            {sentMessage}
          </AlertBanner>
        )}

        <form id="report-form" onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="rep-reason" className="font-body text-label-md text-light-on-surface">
              Reason
            </label>
            <select
              id="rep-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {otherMembers.length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="rep-member" className="font-body text-label-md text-light-on-surface">
                Member involved (optional)
              </label>
              <select
                id="rep-member"
                value={reportedUserId}
                onChange={(e) => setReportedUserId(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                <option value="">General circle issue</option>
                {otherMembers.map((m) => (
                  <option key={m.userId} value={String(m.userId)}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="rep-notes" className="font-body text-label-md text-light-on-surface">
              Details (sent to moderation team)
            </label>
            <textarea
              id="rep-notes"
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <footer className="flex items-center justify-end gap-gutter-sm">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Close
            </Button>
            <button
              type="submit"
              disabled={submitting}
              className="px-gutter-xl py-gutter-sm rounded bg-light-error text-light-on-error font-body text-label-lg hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? 'Submitting…' : 'Submit report'}
            </button>
          </footer>
        </form>
      </article>
    </div>
  );
}
