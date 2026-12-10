import { Link } from 'react-router-dom';

function getIconClass(tone) {
  if (tone === 'success') return 'text-light-success';
  if (tone === 'primary') return 'text-light-primary';
  return 'text-light-on-surface-variant';
}

export function InsightsCard({ insights = [] }) {
  return (
    <article
      data-component-id="card-insights"
      data-component-type="card"
      data-component-variant="elevated"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md"
    >
      <h2 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
        Behavioural insights
      </h2>

      {insights.length === 0 ? (
        <div
          id="insights-empty"
          className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col items-start gap-gutter-sm"
        >
          <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
            Log at least two check-ins across your scheduled routines to surface timing, consistency, and postponement patterns from your real records.
          </p>
          <Link to="/today" className="font-body text-label-md text-light-primary hover:underline">
            Go to Today check-ins
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-sm">
          {insights.map((item) => (
            <div
              key={item.id}
              className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-start gap-gutter-sm"
            >
              <span
                className={`material-symbols-outlined text-title-md shrink-0 ${getIconClass(item.tone)}`}
                aria-hidden="true"
              >
                {item.icon || 'insights'}
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface">
                  {item.title}
                </span>
                <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  {item.description}
                </span>
                {item.ctaTo && (
                  <Link
                    to={item.ctaTo}
                    className="font-body text-label-md text-light-primary hover:underline self-start mt-gutter-xs"
                  >
                    Adjust in Goals &amp; Routines
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
