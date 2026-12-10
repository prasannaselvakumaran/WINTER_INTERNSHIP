import { useEffect, useRef, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

const CATEGORIES = ['Personal Development', 'Learning', 'Career', 'Fitness', 'Other'];
const PRIORITIES = ['High', 'Medium', 'Low'];

export function GoalModal({
  open,
  goal = null,
  submitting = false,
  serverError = '',
  onClose,
  onSave
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Personal Development');
  const [priority, setPriority] = useState('Medium');
  const [targetDate, setTargetDate] = useState('');
  const [description, setDescription] = useState('');
  const [titleError, setTitleError] = useState('');

  const titleRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setTitle(goal ? goal.title : '');
    setCategory(goal ? goal.category : 'Personal Development');
    setPriority(goal ? goal.priority || 'Medium' : 'Medium');
    setTargetDate(goal?.targetDate ? goal.targetDate : '');
    setDescription(goal?.description ? goal.description : '');
    setTitleError('');
    window.requestAnimationFrame(() => titleRef.current?.focus());
  }, [open, goal]);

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
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError('Enter a title for your goal.');
      titleRef.current?.focus();
      return;
    }
    setTitleError('');
    onSave({
      title: trimmed,
      category,
      priority,
      targetDate: targetDate || null,
      description: description.trim() || null
    });
  }

  return (
    <div
      id="goal-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-title"
    >
      <div
        className="modal-backdrop fixed inset-0 bg-light-on-surface/40"
        onClick={() => !submitting && onClose()}
      />
      <article className="relative z-10 w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 id="goal-modal-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
            {goal ? 'Edit goal' : 'Create goal'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close goal dialog"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {serverError && <AlertBanner variant="error">{serverError}</AlertBanner>}

        <form id="goal-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="gm-title" className="font-body text-label-md text-light-on-surface">
              <span data-design-text-token="label-md">Goal title</span>
            </label>
            <input
              ref={titleRef}
              id="gm-title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError && e.target.value.trim()) setTitleError('');
              }}
              placeholder="e.g., Build a consistent morning reading habit"
              aria-invalid={titleError ? 'true' : undefined}
              className={`w-full px-gutter-md py-gutter-sm rounded border bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:ring-2 focus:outline-none ${
                titleError
                  ? 'border-light-error focus:border-light-error focus:ring-light-error/20'
                  : 'border-light-outline-variant focus:border-light-primary focus:ring-light-primary/20'
              }`}
            />
            {titleError && (
              <span role="alert" className="font-body text-body-sm text-light-error">
                {titleError}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="gm-category" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Category</span>
              </label>
              <select
                id="gm-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="gm-priority" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Priority</span>
              </label>
              <select
                id="gm-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="gm-date" className="font-body text-label-md text-light-on-surface">
                <span data-design-text-token="label-md">Target date (optional)</span>
              </label>
              <input
                id="gm-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="gm-desc" className="font-body text-label-md text-light-on-surface">
              <span data-design-text-token="label-md">Short description</span>
            </label>
            <textarea
              id="gm-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What outcome are you aiming for?"
              className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting} loadingText="Saving…">
              Save goal
            </Button>
          </footer>
        </form>
      </article>
    </div>
  );
}
