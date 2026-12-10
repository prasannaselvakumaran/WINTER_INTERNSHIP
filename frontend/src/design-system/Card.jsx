export function Card({ children, className = '', ...props }) {
  return (
    <article
      data-component-id="card-elevated"
      data-component-type="card"
      data-component-variant="elevated"
      className={`bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant rounded-xl p-gutter-xl sm:p-gutter-2xl shadow-sm ${className}`}
      {...props}
    >
      {children}
    </article>
  );
}
