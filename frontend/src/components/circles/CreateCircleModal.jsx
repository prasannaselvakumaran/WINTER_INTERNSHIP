import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

export function CreateCircleModal({
  open,
  submitting = false,
  serverError = '',
  onClose,
  onSubmit
}) {
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [purpose, setPurpose] = useState('');
  const [challengeTitle, setChallengeTitle] = useState('');
  const [challengeRules, setChallengeRules] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName('');
    setObjective('');
    setPurpose('');
    setChallengeTitle('');
    setChallengeRules('');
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
    if (!name.trim()) {
      setValidationError('Enter a circle name.');
      return;
    }
    if (!objective.trim()) {
      setValidationError('Enter a shared objective.');
      return;
    }
    setValidationError('');
    onSubmit({
      name: name.trim(),
      objective: objective.trim(),
      purpose: purpose.trim() || null,
      challengeTitle: challengeTitle.trim() || null,
      challengeRules: challengeRules.trim() || null
    });
  }

  const activeError = validationError || serverError;

  return (
    <div
      id="create-circle-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-modal-title"
    >
      <div className="fixed inset-0 bg-light-on-surface/40" onClick={() => !submitting && onClose()} />
      <article className="relative z-10 w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg max-h-[90vh] overflow-y-auto">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 id="cc-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            Create circle
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close create circle dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {activeError && <AlertBanner variant="error">{activeError}</AlertBanner>}

        <form id="create-circle-form" onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="cc-name" className="font-body text-label-md text-light-on-surface">
              Circle name
            </label>
            <input
              id="cc-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="e.g., Quiet Evening Readers"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="cc-objective" className="font-body text-label-md text-light-on-surface">
              Shared objective
            </label>
            <input
              id="cc-objective"
              type="text"
              required
              value={objective}
              onChange={(e) => {
                setObjective(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="e.g., 3 evening reading sessions per week"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="cc-purpose" className="font-body text-label-md text-light-on-surface">
              Circle purpose (optional)
            </label>
            <textarea
              id="cc-purpose"
              rows={2}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Who is this circle for and how will you support each other?"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="cc-challenge-title" className="font-body text-label-md text-light-on-surface">
              Current sprint / challenge title (optional)
            </label>
            <input
              id="cc-challenge-title"
              type="text"
              value={challengeTitle}
              onChange={(e) => setChallengeTitle(e.target.value)}
              placeholder="e.g., 3-Week Morning Consistency"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="cc-challenge-rules" className="font-body text-label-md text-light-on-surface">
              Sprint commitment note (optional)
            </label>
            <input
              id="cc-challenge-rules"
              type="text"
              value={challengeRules}
              onChange={(e) => setChallengeRules(e.target.value)}
              placeholder="e.g., Check in at least 3x per week"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting} loadingText="Creating…">
              Create
            </Button>
          </footer>
        </form>
      </article>
    </div>
  );
}
