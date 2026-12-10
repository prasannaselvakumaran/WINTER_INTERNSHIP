import { Link } from 'react-router-dom';
import { BrandLogo, Card } from '../design-system/index.js';

export function AuthShell({ children }) {
  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-gutter-lg py-gutter-2xl sm:px-gutter-xl bg-light-surface text-light-on-surface">
      <main className="w-full max-w-md flex flex-col gap-gutter-xl">
        {/* Brand Header */}
        <header className="flex flex-col items-center text-center gap-gutter-sm">
          <Link
            to="/sign-in"
            className="inline-flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
          >
            <BrandLogo size="md" wordmarkSize="headline-md" />
          </Link>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose"
          >
            Personal accountability for daily check-ins, clear milestones, and steady follow-through.
          </p>
        </header>

        {/* Authentication Card */}
        <Card>{children}</Card>

        {/* Subtle Trust Footer */}
        <footer className="text-center">
          <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
            Your goal data stays private and encrypted in transit.
          </p>
        </footer>
      </main>
    </div>
  );
}
