import { useEffect, useState } from 'react';
import { AlertBanner, Button } from '../../design-system/index.js';

export function WeeklyReflectionCard({
  reflection = null,
  weekStartDate = '',
  onSave
}) {
  const [wentWell, setWentWell] = useState('');
  const [barriers, setBarriers] = useState('');
  const [scheduleRealistic, setScheduleRealistic] = useState('');
  const [nextWeekChange, setNextWeekChange] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setWentWell(reflection?.wentWell || '');
    setBarriers(reflection?.barriers || '');
    setScheduleRealistic(reflection?.scheduleRealistic || '');
    setNextWeekChange(reflection?.nextWeekChange || '');
  }, [
    reflection?.weekStartDate,
    reflection?.wentWell,
    reflection?.barriers,
    reflection?.scheduleRealistic,
    reflection?.nextWeekChange
  ]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setSavedNotice('');

    if (
      !wentWell.trim() &&
      !barriers.trim() &&
      !scheduleRealistic.trim() &&
      !nextWeekChange.trim()
    ) {
      setErrorMessage('Enter at least one reflection note before saving.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSave({
        weekStartDate: reflection?.weekStartDate || weekStartDate || undefined,
        wentWell,
        barriers,
        scheduleRealistic,
        nextWeekChange
      });
      setSavedNotice(res?.message || 'Reflection saved for this week.');
    } catch (err) {
      setErrorMessage(err?.message || 'Unable to save weekly reflection.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <article
      data-component-id="card-reflection"
      data-component-type="card"
      data-component-variant="elevated"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
    >
      <header className="flex flex-col gap-gutter-xs">
        <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
          Weekly reflection (optional)
        </h2>
        <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
          A short check-in with yourself to decide what to keep or change next week.
        </p>
      </header>

      {savedNotice && (
        <AlertBanner id="reflection-saved-alert" variant="success">
          {savedNotice}
        </AlertBanner>
      )}
      {errorMessage && (
        <AlertBanner variant="error">{errorMessage}</AlertBanner>
      )}

      <form id="reflection-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="ref-well" className="font-body text-label-md text-light-on-surface">
            <span data-design-text-token="label-md">What went well?</span>
          </label>
          <textarea
            id="ref-well"
            rows={2}
            value={wentWell}
            onChange={(e) => setWentWell(e.target.value)}
            placeholder="e.g., Morning reading felt effortless before checking email."
            className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="ref-barrier" className="font-body text-label-md text-light-on-surface">
            <span data-design-text-token="label-md">What prevented me from following through?</span>
          </label>
          <textarea
            id="ref-barrier"
            rows={2}
            value={barriers}
            onChange={(e) => setBarriers(e.target.value)}
            placeholder="e.g., Afternoon meetings ran over on Tuesday and Friday."
            className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="ref-realistic" className="font-body text-label-md text-light-on-surface">
            <span data-design-text-token="label-md">Was my schedule realistic?</span>
          </label>
          <input
            id="ref-realistic"
            type="text"
            value={scheduleRealistic}
            onChange={(e) => setScheduleRealistic(e.target.value)}
            placeholder="e.g., Mostly yes, except 10 AM deep work blocks"
            className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="ref-change" className="font-body text-label-md text-light-on-surface">
            <span data-design-text-token="label-md">What should I change next week?</span>
          </label>
          <input
            id="ref-change"
            type="text"
            value={nextWeekChange}
            onChange={(e) => setNextWeekChange(e.target.value)}
            placeholder="e.g., Move portfolio work to 4:00 PM"
            className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={submitting} loadingText="Saving…">
            Save reflection
          </Button>
        </div>
      </form>
    </article>
  );
}
