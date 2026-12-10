export function BrandLogo({ size = 'md', showWordmark = true, wordmarkSize = 'headline-md' }) {
  const iconDims = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textClass =
    wordmarkSize === 'title-md'
      ? 'font-headline text-title-md text-light-on-surface'
      : 'font-headline text-headline-md text-light-on-surface';

  return (
    <span className="inline-flex items-center gap-gutter-sm">
      <svg className={`${iconDims} text-light-primary shrink-0`} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" />
        <circle cx="16" cy="16" r="7" stroke="#FFFFFF" strokeWidth="2.25" />
        <path
          d="M13 16.2L15.1 18.3L19.5 13.7"
          stroke="#FFFFFF"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span data-design-text-token={wordmarkSize} className={textClass}>
          GoalSync
        </span>
      )}
    </span>
  );
}
