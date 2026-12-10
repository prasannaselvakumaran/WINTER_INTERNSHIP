import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

const TABS = [
  { id: 'complete', label: 'Complete' },
  { id: 'minimum', label: 'Minimum' },
  { id: 'partial', label: 'Partial' },
  { id: 'reschedule', label: 'Reschedule' },
  { id: 'skip', label: 'Skip' }
];

export function CheckInModal({
  occurrence,
  initialTab = 'complete',
  rescheduleSlots = [],
  submitting = false,
  serverError = '',
  onClose,
  onSave
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [partialDetail, setPartialDetail] = useState('');
  const [skipReason, setSkipReason] = useState('');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(0);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    setActiveTab(initialTab);
    setPartialDetail('');
    setSkipReason('');
    setSelectedSlotIndex(0);
    setValidationError('');
  }, [occurrence?.id, initialTab]);

  useEffect(() => {
    if (!occurrence) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [occurrence, submitting, onClose]);

  if (!occurrence) return null;

  const activeError = validationError || serverError;

  function handleSave() {
    setValidationError('');

    if (activeTab === 'partial') {
      if (!partialDetail.trim()) {
        setValidationError('Enter the partial effort or progress you completed.');
        return;
      }
      onSave({
        action: 'partial',
        partialDetail: partialDetail.trim()
      });
      return;
    }

    if (activeTab === 'reschedule') {
      const chosen = rescheduleSlots[selectedSlotIndex];
      if (!chosen) {
        setValidationError('Choose an open slot to reschedule this commitment.');
        return;
      }
      onSave({
        action: 'reschedule',
        rescheduleDate: chosen.date,
        rescheduleTime: chosen.time
      });
      return;
    }

    if (activeTab === 'skip') {
      onSave({
        action: 'skip',
        skipReason: skipReason.trim() || null
      });
      return;
    }

    onSave({ action: activeTab });
  }

  return (
    <div
      id="checkin-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-activity-title"
    >
      <div
        id="modal-backdrop"
        className="fixed inset-0 bg-light-on-surface/40"
        onClick={() => !submitting && onClose()}
      />

      <article className="relative z-10 w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span id="modal-goal-name" data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant">
              {occurrence.goalTitle}
            </span>
            <h2 id="modal-activity-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
              {occurrence.routineName}
            </h2>
          </div>
          <button
            id="btn-close-modal"
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close check-in dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Action Selector Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-gutter-xs" role="tablist" aria-label="Check-in options">
          {TABS.filter((tab) => tab.id !== 'minimum' || occurrence.minimumAllowed !== false).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active ? 'true' : 'false'}
                disabled={submitting}
                onClick={() => {
                  setActiveTab(tab.id);
                  setValidationError('');
                }}
                className={`py-gutter-sm px-gutter-xs rounded border font-body text-label-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                  active
                    ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                    : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeError && <AlertBanner variant="error">{activeError}</AlertBanner>}

        {activeTab === 'complete' && (
          <div id="tab-complete" className="flex flex-col gap-gutter-md">
            <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant">
              Mark this scheduled commitment as fully completed for today.
            </p>
          </div>
        )}

        {activeTab === 'minimum' && (
          <div id="tab-minimum" className="flex flex-col gap-gutter-sm">
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs">
              <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                Minimum acceptable version
              </span>
              <span id="modal-min-rule" data-design-text-token="body-md" className="font-body text-body-md text-light-primary">
                {occurrence.minimumEffort}
              </span>
            </div>
            <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
              Completing the minimum version counts toward your schedule-aware streak and keeps momentum alive on low-energy days.
            </p>
          </div>
        )}

        {activeTab === 'partial' && (
          <div id="tab-partial" className="flex flex-col gap-gutter-sm">
            <label htmlFor="partial-effort-input" className="font-body text-label-md text-light-on-surface">
              <span data-design-text-token="label-md">Actual effort or progress</span>
            </label>
            <input
              id="partial-effort-input"
              type="text"
              value={partialDetail}
              onChange={(e) => {
                setPartialDetail(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="e.g., 15 of 35 min, or 2 of 4 sets"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
            <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
              Partial progress is tracked honestly without inflating full completion counts.
            </span>
          </div>
        )}

        {activeTab === 'reschedule' && (
          <div id="tab-reschedule" className="flex flex-col gap-gutter-sm">
            <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
              Choose an open slot (updates this commitment without losing its original record)
            </span>
            <div id="reschedule-slots" className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
              {rescheduleSlots.map((slot, index) => {
                const active = index === selectedSlotIndex;
                return (
                  <button
                    key={`${slot.date}-${slot.time}`}
                    type="button"
                    aria-pressed={active ? 'true' : 'false'}
                    onClick={() => setSelectedSlotIndex(index)}
                    className={`text-left px-gutter-md py-gutter-sm rounded border font-body text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                      active
                        ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                        : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                    }`}
                  >
                    {slot.label}
                  </button>
                );
              })}
            </div>
            <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
              Rescheduled activities stay marked as Rescheduled—not Completed.
            </span>
          </div>
        )}

        {activeTab === 'skip' && (
          <div id="tab-skip" className="flex flex-col gap-gutter-sm">
            <label htmlFor="skip-reason-input" className="font-body text-label-md text-light-on-surface">
              <span data-design-text-token="label-md">Reason (optional, private)</span>
            </label>
            <input
              id="skip-reason-input"
              type="text"
              value={skipReason}
              onChange={(e) => setSkipReason(e.target.value)}
              placeholder="Optional note, e.g., Traveling or resting"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>
        )}

        <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button
            id="btn-save-checkin"
            variant="primary"
            loading={submitting}
            loadingText="Saving…"
            onClick={handleSave}
          >
            Save check-in
          </Button>
        </footer>
      </article>
    </div>
  );
}
