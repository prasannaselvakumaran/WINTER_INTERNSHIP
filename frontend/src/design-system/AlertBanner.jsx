export function AlertBanner({ variant = 'error', children, className = '', id }) {
  const isError = variant === 'error';
  const containerClasses = isError
    ? 'bg-light-error-container text-light-on-error-container border-light-error/20'
    : 'bg-light-success-container text-light-on-success-container border-light-success/20';

  return (
    <div
      id={id}
      role={isError ? 'alert' : 'status'}
      data-component-id={isError ? 'alert-error' : 'alert-success'}
      data-component-type="alert"
      data-component-variant={variant}
      className={`flex items-start gap-gutter-md p-gutter-md rounded border ${containerClasses} ${className}`}
    >
      <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
        {isError ? 'error' : 'check_circle'}
      </span>
      <span data-design-text-token="body-md" className="font-body text-body-md">
        {children}
      </span>
    </div>
  );
}
