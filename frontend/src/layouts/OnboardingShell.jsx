import { BrandLogo, Button, Card } from '../design-system/index.js';

export function OnboardingShell({ currentStep, onUseDefaults, disableActions = false, children }) {
  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      {/* Focused Onboarding Header */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-3xl mx-auto px-gutter-lg sm:px-gutter-xl py-gutter-lg flex items-center justify-between gap-gutter-md">
          <BrandLogo size="sm" wordmarkSize="title-md" />

          <div className="flex items-center gap-gutter-sm shrink-0">
            <span
              id="step-counter-label"
              data-design-text-token="label-md"
              className="font-body text-label-md text-light-on-surface-variant tabular-nums shrink-0"
            >
              Step {currentStep} of 3
            </span>
            <Button
              id="btn-use-defaults"
              variant="tertiary"
              disabled={disableActions}
              onClick={onUseDefaults}
              className="shrink-0"
            >
              <span data-design-text-token="label-md">Use defaults</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main 3-Step Guided Workflow */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-gutter-lg sm:px-gutter-xl py-gutter-xl sm:py-gutter-2xl flex flex-col gap-gutter-xl">
        {children}
      </main>
    </div>
  );
}

export function OnboardingCard({ children }) {
  return <Card>{children}</Card>;
}
