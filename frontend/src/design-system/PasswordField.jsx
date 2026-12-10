import { forwardRef, useState } from 'react';

export const PasswordField = forwardRef(function PasswordField(
  {
    id,
    name,
    label,
    error,
    hint,
    rightAction,
    toggleLabelTarget = 'password',
    className = '',
    ...props
  },
  ref
) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  const borderClasses = error
    ? 'border-light-error focus:border-light-error focus:ring-light-error/20'
    : 'border-light-outline-variant focus:border-light-primary focus:ring-light-primary/20';

  return (
    <div
      data-component-id="input-field-password"
      data-component-type="input-field"
      data-component-variant="password"
      className={`flex flex-col gap-gutter-xs ${className}`}
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <label htmlFor={id} className="font-body text-label-md text-light-on-surface">
          <span data-design-text-token="label-md">{label}</span>
        </label>
        {rightAction}
      </div>

      <div className="relative flex items-center">
        <input
          ref={ref}
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`w-full pl-gutter-md pr-section py-gutter-md rounded border bg-light-surface-container-lowest font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-2 focus:outline-none transition-colors duration-state-change ${borderClasses}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          data-component-id="button-icon"
          data-component-type="button"
          data-component-variant="icon"
          aria-label={`${visible ? 'Hide' : 'Show'} ${toggleLabelTarget}`}
          aria-pressed={visible ? 'true' : 'false'}
          className="absolute right-1.5 inline-flex items-center justify-center p-gutter-sm rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            {visible ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      </div>

      {hint && (
        <div id={hintId} data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
          {hint}
        </div>
      )}

      {error && (
        <span
          id={errorId}
          role="alert"
          data-design-text-token="body-sm"
          className="flex items-center gap-gutter-xs font-body text-body-sm text-light-error"
        >
          <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
            error
          </span>
          <span className="error-message">{error}</span>
        </span>
      )}
    </div>
  );
});
