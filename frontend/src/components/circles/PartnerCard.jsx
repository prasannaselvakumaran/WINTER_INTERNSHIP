import { AlertBanner } from '../../design-system/index.js';

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PartnerCard({
  partner = null,
  busy = false,
  feedbackMessage = '',
  onEncourage,
  onRequestUpdate,
  onRemovePartner
}) {
  if (!partner) {
    return (
      <article
        data-component-id="card-partner"
        data-component-type="card"
        data-component-variant="elevated"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col gap-gutter-xs">
          <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
            1-on-1 Accountability Partner
          </h2>
          <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant text-pretty">
            No accountability partner paired yet. Select &ldquo;Set as partner&rdquo; on any member inside one of your circles to pair for quick check-ins and encouragement.
          </p>
        </div>
      </article>
    );
  }

  return (
    <article
      data-component-id="card-partner"
      data-component-type="card"
      data-component-variant="elevated"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
    >
      <header className="flex items-start justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-md min-w-0">
          <div className="w-10 h-10 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-body text-label-lg shrink-0">
            <span data-design-text-token="label-lg">{getInitials(partner.fullName)}</span>
          </div>
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface truncate">
              {partner.fullName}
            </h2>
            <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant truncate">
              1-on-1 Partner · {partner.circleName}
            </span>
          </div>
        </div>
        <span data-design-text-token="label-sm" className="px-gutter-sm py-gutter-xs rounded bg-light-success-container text-light-on-success-container font-body text-label-sm shrink-0">
          {partner.status}
        </span>
      </header>

      <div className="flex flex-col gap-gutter-xs p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
        <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
          Permitted shared commitments
        </span>
        <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
          {!partner.sharingEnabled
            ? `${partner.fullName} has not shared routines in this circle.`
            : partner.sharedCommitments.length > 0
              ? partner.sharedCommitments.join(' · ')
              : 'Sharing enabled, no routines linked yet.'}
        </span>
        {partner.recentCheckins && partner.recentCheckins.length > 0 && (
          <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
            Recent check-ins:{' '}
            {partner.recentCheckins
              .map((chk) => `${chk.routineName}: ${chk.status} (${chk.scheduledDate})`)
              .join(' · ')}
          </span>
        )}
      </div>

      {feedbackMessage && (
        <AlertBanner id="partner-feedback" variant="success">
          {feedbackMessage}
        </AlertBanner>
      )}

      <div className="flex flex-col gap-gutter-xs">
        <button
          id="btn-encourage"
          type="button"
          disabled={busy}
          onClick={() => onEncourage(partner.circleId, partner.userId)}
          className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            thumb_up
          </span>
          <span data-design-text-token="label-md">Send encouragement</span>
        </button>
        <button
          id="btn-request-update"
          type="button"
          disabled={busy}
          onClick={() => onRequestUpdate(partner.circleId, partner.userId)}
          className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low disabled:opacity-60"
        >
          <span data-design-text-token="label-md">Request update</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onRemovePartner}
          className="w-full px-gutter-md py-gutter-xs rounded text-light-on-surface-variant font-body text-label-sm hover:bg-light-surface-container-low disabled:opacity-60"
        >
          Unpair partner
        </button>
      </div>
    </article>
  );
}
