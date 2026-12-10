import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { BrandLogo } from '../design-system/index.js';
import { isAdminRole } from '../utils/routing.js';

const BASE_NAV_ITEMS = [
  { to: '/today', label: 'Today', icon: 'today' },
  { to: '/goals-routines', label: 'Goals & Routines', icon: 'checklist' },
  { to: '/progress', label: 'Progress', icon: 'insights' },
  { to: '/accountability-circles', label: 'Accountability Circles', icon: 'groups' },
  { to: '/profile', label: 'Profile', icon: 'person' }
];

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({
  topBadgeIcon = 'lock',
  topBadgeLabel = 'Private check-ins',
  topRightContent = null,
  maxWidthClass = 'max-w-6xl',
  children
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = isAdminRole(user?.role)
    ? [...BASE_NAV_ITEMS, { to: '/admin', label: 'Admin Console', icon: 'admin_panel_settings' }]
    : BASE_NAV_ITEMS;

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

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

  const initials = getInitials(user?.fullName);

  function renderNavLinks(onClickItem) {
    return navItems.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={onClickItem}
        className={({ isActive }) =>
          isActive
            ? 'flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
            : 'flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-body text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
        }
      >
        <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
          {item.icon}
        </span>
        <span data-design-text-token="label-lg">{item.label}</span>
      </NavLink>
    ));
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      {/* Persistent Desktop Application Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto border-r border-light-outline-variant bg-light-surface-container-lowest">
        <div className="px-gutter-xl py-gutter-lg border-b border-light-outline-variant flex items-center gap-gutter-sm">
          <BrandLogo size="sm" wordmarkSize="title-md" />
        </div>

        <nav aria-label="Main navigation" className="flex-1 p-gutter-md flex flex-col gap-gutter-xs">
          {renderNavLinks()}
        </nav>

        <div className="p-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-md min-w-0">
            <div className="w-9 h-9 rounded-full bg-light-surface-container text-light-on-surface flex items-center justify-center font-body text-label-md shrink-0">
              <span data-design-text-token="label-md">{initials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span data-design-text-token="label-md" className="font-body text-label-md text-light-on-surface truncate">
                {user?.fullName || 'GoalSync User'}
              </span>
              <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant truncate">
                Personal mode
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

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div
          id="mobile-drawer"
          className="fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            id="mobile-drawer-backdrop"
            className="fixed inset-0 bg-light-on-surface/30"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-full min-h-screen bg-light-surface-container-lowest border-r border-light-outline-variant flex flex-col z-50">
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <span data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                GoalSync
              </span>
              <button
                id="btn-close-drawer"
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
            <nav aria-label="Mobile menu" className="flex-1 p-gutter-md flex flex-col gap-gutter-xs">
              {renderNavLinks(() => setDrawerOpen(false))}
            </nav>
            <div className="p-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-label-md text-light-on-surface truncate">
                {user?.fullName || 'GoalSync User'}
              </span>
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

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Navigation */}
        <header className="sticky top-0 z-20 w-full border-b border-light-outline-variant bg-light-surface-container-lowest">
          <div className={`${maxWidthClass} mx-auto px-gutter-lg sm:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-md`}>
            <div className="flex items-center gap-gutter-sm">
              <button
                id="btn-open-drawer"
                type="button"
                aria-label="Open navigation"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden inline-flex items-center justify-center p-gutter-sm rounded text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  menu
                </span>
              </button>
              <span className="lg:hidden font-headline text-title-md text-light-on-surface" data-design-text-token="title-md">
                GoalSync
              </span>
              <span className="hidden lg:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-on-surface-variant font-body text-label-sm">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  {topBadgeIcon}
                </span>
                <span data-design-text-token="label-sm">{topBadgeLabel}</span>
              </span>
            </div>

            {topRightContent && <div className="flex items-center gap-gutter-sm">{topRightContent}</div>}
          </div>
        </header>

        <main className={`flex-1 w-full ${maxWidthClass} mx-auto px-gutter-lg sm:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl`}>
          {children}
        </main>
      </div>
    </div>
  );
}
