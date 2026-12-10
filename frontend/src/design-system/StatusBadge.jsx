export const ACTIVITY_STATUS_CONFIG = {
  Pending: {
    label: 'Pending',
    icon: 'pending_actions',
    badgeClass: 'bg-light-secondary-container text-light-on-secondary-container'
  },
  Upcoming: {
    label: 'Upcoming',
    icon: 'schedule',
    badgeClass: 'bg-light-surface-container text-light-on-surface-variant'
  },
  Completed: {
    label: 'Completed',
    icon: 'check_circle',
    badgeClass: 'bg-light-success-container text-light-on-success-container'
  },
  'Minimum completed': {
    label: 'Minimum Completed',
    icon: 'verified',
    badgeClass: 'bg-light-success-container text-light-on-success-container'
  },
  'Partially completed': {
    label: 'Partially Completed',
    icon: 'contrast',
    badgeClass: 'bg-light-tertiary-container text-light-on-tertiary-container'
  },
  Rescheduled: {
    label: 'Rescheduled',
    icon: 'event_repeat',
    badgeClass: 'bg-light-secondary-container text-light-on-secondary-container'
  },
  Skipped: {
    label: 'Skipped',
    icon: 'skip_next',
    badgeClass: 'bg-light-surface-container text-light-on-surface-variant'
  },
  Missed: {
    label: 'Missed',
    icon: 'history',
    badgeClass: 'bg-light-error-container text-light-on-error-container'
  }
};

export function StatusBadge({ status }) {
  const cfg = ACTIVITY_STATUS_CONFIG[status] || ACTIVITY_STATUS_CONFIG.Pending;
  return (
    <span
      className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded font-body text-label-sm ${cfg.badgeClass}`}
    >
      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
        {cfg.icon}
      </span>
      <span data-design-text-token="label-sm">{cfg.label}</span>
    </span>
  );
}
