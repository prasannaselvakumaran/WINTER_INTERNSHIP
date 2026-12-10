import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { BrandLogo } from '../design-system/index.js';

export const ADMIN_NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'users', label: 'User Management', icon: 'manage_accounts' },
  { id: 'circles', label: 'Circle Management', icon: 'groups' },
  { id: 'challenges', label: 'Challenges', icon: 'emoji_events' },
  { id: 'moderation', label: 'Reports & Moderation', icon: 'gavel' },
  { id: 'activity', label: 'System Activity', icon: 'history' },
  { id: 'settings', label: 'Admin Settings', icon: 'admin_panel_settings' }
];

const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  MODERATOR: 'Moderator',
  SUPPORT: 'Support'
};

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminShell({
  activeView,
  onSelectView,
  pendingReportsCount = 0,
  children
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setDrawerOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  async function handleSignOut() {
    await logout();
    navigate('/sign-in', { replace: true });
  }

  const roleLabel = ROLE_LABELS[user?.role] || user?.role || 'Administrator';
  const initials = getInitials(user?.fullName);

  function renderNavButtons(closeOnSelect = false) {
    return ADMIN_NAV_ITEMS.map((item) => {
      const isActive = activeView === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            onSelectView(item.id);
            if (closeOnSelect) setDrawerOpen(false);
          }}
          aria-current={isActive ? 'page' : undefined}
          className={
            isActive
              ? 'w-full flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
              : 'w-full flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-body text-label-lg text-left transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
          }
        >
          <span className="flex items-center gap-gutter-md min-w-0">
            <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
              {item.icon}
            </span>
            <span data-design-text-token="label-lg" className="truncate">
              {item.label}
            </span>
          </span>
          {item.id === 'moderation' && pendingReportsCount > 0 && (
            <span
              data-testid="moderation-badge"
              className="px-gutter-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm shrink-0"
            >
              {pendingReportsCount}
            </span>
          )}
        </button>
      );
    });
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      {/* Persistent Admin Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto border-r border-light-outline-variant bg-light-surface-container-lowest">
        <div className="px-gutter-xl py-gutter-lg border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <BrandLogo size="sm" wordmarkSize="title-md" />
          <span className="px-gutter-sm py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
            Admin
          </span>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 p-gutter-md flex flex-col gap-gutter-xs">
          {renderNavButtons(false)}
        </nav>

        <div className="p-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-md min-w-0">
            <div className="w-9 h-9 rounded-full bg-light-surface-container text-light-on-surface flex items-center justify-center font-body text-label-md shrink-0">
              <span>{initials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-body text-label-md text-light-on-surface truncate">
                {user?.fullName || 'Administrator'}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                {roleLabel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              logout
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Admin Navigation Drawer */}
      {drawerOpen && (
        <div
          id="mobile-admin-drawer"
          className="fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation drawer"
        >
          <div
            className="fixed inset-0 bg-light-on-surface/30"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-full min-h-screen bg-light-surface-container-lowest border-r border-light-outline-variant flex flex-col z-50">
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-gutter-sm">
                <span className="font-headline text-title-md text-light-on-surface">GoalSync</span>
                <span className="px-gutter-sm py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
                  Admin
                </span>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setDrawerOpen(false)}
                className="p-gutter-sm rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <nav aria-label="Mobile admin menu" className="flex-1 p-gutter-md flex flex-col gap-gutter-xs">
              {renderNavButtons(true)}
            </nav>
            <div className="p-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col min-w-0">
                <span className="font-body text-label-md text-light-on-surface truncate">
                  {user?.fullName || 'Administrator'}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                  {roleLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  logout
                </span>
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Administrative Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 w-full border-b border-light-outline-variant bg-light-surface-container-lowest">
          <div className="max-w-7xl mx-auto px-gutter-lg sm:px-gutter-xl py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <button
                id="btn-open-admin-drawer"
                type="button"
                aria-label="Open admin navigation"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden inline-flex items-center justify-center p-gutter-sm rounded text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  menu
                </span>
              </button>
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface-variant font-body text-label-sm">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  verified_user
                </span>
                <span>Scope: Account status, public circles &amp; reported content</span>
              </span>
            </div>

            <div className="flex items-center gap-gutter-sm">
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  shield_person
                </span>
                <span>Role: {roleLabel} (Server-assigned)</span>
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  logout
                </span>
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-gutter-lg sm:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
          {children}
        </main>
      </div>
    </div>
  );
}
