import { forwardRef } from 'react';

export const InputField = forwardRef(function InputField(
  {
    id,
    name,
    label,
    type = 'text',
    error,
    hint,
    rightAction,
    className = '',
    inputClassName = '',
    ...props
  },
  ref
) {
  const errorId = `${id}-error`;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  const borderClasses = error
    ? 'border-light-error focus:border-light-error focus:ring-light-error/20'
    : 'border-light-outline-variant focus:border-light-primary focus:ring-light-primary/20';

  return (
    <div
      data-component-id="input-field-text"
      data-component-type="input-field"
      data-component-variant={type}
      className={`flex flex-col gap-gutter-xs ${className}`}
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <label htmlFor={id} className="font-body text-label-md text-light-on-surface">
          <span data-design-text-token="label-md">{label}</span>
        </label>
        {rightAction}
      </div>

      <input
        ref={ref}
        id={id}
        name={name}
        type={type}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full px-gutter-md py-gutter-md rounded border bg-light-surface-container-lowest font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-2 focus:outline-none transition-colors duration-state-change ${borderClasses} ${inputClassName}`}
        {...props}
      />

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
