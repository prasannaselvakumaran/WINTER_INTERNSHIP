export function Button({
  variant = 'primary',
  type = 'button',
  loading = false,
  loadingText,
  fullWidth = false,
  className = '',
  disabled = false,
  children,
  ...props
}) {
  const baseClasses =
    'inline-flex items-center justify-center gap-gutter-sm rounded font-body transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:opacity-60 disabled:cursor-not-allowed';

  const variantClasses = {
    primary:
      'px-gutter-xl py-gutter-md bg-light-primary text-light-on-primary text-label-lg hover:bg-light-primary-container focus-visible:ring-offset-2 active:opacity-90',
    secondary:
      'px-gutter-xl py-gutter-md bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant text-label-lg hover:bg-light-surface-container-low focus-visible:ring-offset-2',
    tertiary:
      'px-gutter-xs py-gutter-xs text-light-primary text-label-md hover:underline',
    icon:
      'p-gutter-sm text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
  };

  const widthClass = fullWidth ? 'w-full' : '';
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? 'true' : undefined}
      data-component-id={`button-${variant}`}
      data-component-type="button"
      data-component-variant={variant}
      className={`${baseClasses} ${variantClasses[variant] || variantClasses.primary} ${widthClass} ${className}`}
      {...props}
    >
      {loading && (
        <span className="material-symbols-outlined text-body-lg animate-spin" aria-hidden="true">
          progress_activity
        </span>
      )}
      {loading && loadingText ? <span>{loadingText}</span> : children}
    </button>
  );
}
