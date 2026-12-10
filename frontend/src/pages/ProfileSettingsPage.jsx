import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { profileApi } from '../api/profileApi.js';
import { AppShell } from '../layouts/AppShell.jsx';
import { AlertBanner, Button, PasswordField } from '../design-system/index.js';
import { DeleteAccountModal } from '../components/profile/DeleteAccountModal.jsx';
import { buildTimeZoneOptions, detectSystemTimeZone, formatUserDate } from '../utils/dateFormat.js';

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfileSettingsPage() {
  const { user, logout, clearSession, updateUser } = useAuth();
  const navigate = useNavigate();
  const detectedTz = detectSystemTimeZone();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [profile, setProfile] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [capabilities, setCapabilities] = useState({ inAppReminders: true, emailDelivery: false, pushDelivery: false });

  // Section 1: Personal info
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [infoError, setInfoError] = useState('');
  const [infoSaved, setInfoSaved] = useState('');
  const [infoSaving, setInfoSaving] = useState(false);

  // Section 2: Preferences
  const [timezone, setTimezone] = useState(detectedTz);
  const [dateFormat, setDateFormat] = useState('MMM D, YYYY');
  const [reminderPreference, setReminderPreference] = useState('15 minutes before activity');
  const [prefSaved, setPrefSaved] = useState('');
  const [prefError, setPrefError] = useState('');
  const [prefSaving, setPrefSaving] = useState(false);

  // Section 3: Notifications
  const [notifications, setNotifications] = useState({
    notifyUpcoming: true,
    notifyMissed: true,
    notifyWeekly: true,
    notifyPartner: true,
    notifyCircles: false
  });
  const [notifSaved, setNotifSaved] = useState('');
  const [notifError, setNotifError] = useState('');

  // Section 4: Privacy & export
  const [privacyVisibility, setPrivacyVisibility] = useState('circles_and_partner');
  const [privacyProgressLevel, setPrivacyProgressLevel] = useState('status_only');
  const [privSaved, setPrivSaved] = useState('');
  const [privError, setPrivError] = useState('');
  const [exportMsg, setExportMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  // Section 5: Security
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSaved, setPwSaved] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const [sessionMsg, setSessionMsg] = useState('');
  const [revokingSessions, setRevokingSessions] = useState(false);

  // Section 6: Sign out & Delete account
  const [signingOut, setSigningOut] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    document.title = 'Profile & Settings — GoalSync';
  }, []);

  const hydrateFormFromProfile = useCallback(
    (p) => {
      if (!p) return;
      setProfile(p);
      setFullName(p.fullName || '');
      setEmail(p.email || '');
      setTimezone(p.timezone || detectedTz);
      setDateFormat(p.dateFormat || 'MMM D, YYYY');
      setReminderPreference(p.reminderPreference || '15 minutes before activity');
      setNotifications({
        notifyUpcoming: Boolean(p.notifyUpcoming),
        notifyMissed: Boolean(p.notifyMissed),
        notifyWeekly: Boolean(p.notifyWeekly),
        notifyPartner: Boolean(p.notifyPartner),
        notifyCircles: Boolean(p.notifyCircles)
      });
      setPrivacyVisibility(p.privacyVisibility || 'circles_and_partner');
      setPrivacyProgressLevel(p.privacyProgressLevel || 'status_only');
    },
    [detectedTz]
  );

  const loadSettings = useCallback(async () => {
    setLoadError('');
    try {
      const data = await profileApi.getSettings();
      hydrateFormFromProfile(data.profile);
      setSessions(data.sessions || []);
      if (data.capabilities) setCapabilities(data.capabilities);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load account settings.');
    } finally {
      setLoading(false);
    }
  }, [hydrateFormFromProfile]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await logout();
      navigate('/sign-in', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  async function handleSaveProfileInfo(e) {
    e.preventDefault();
    setInfoError('');
    setInfoSaved('');

    if (!fullName.trim()) {
      setInfoError('Enter your full name.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setInfoError('Enter a valid email address.');
      return;
    }

    setInfoSaving(true);
    try {
      const res = await profileApi.updateInfo({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase()
      });
      hydrateFormFromProfile(res.profile);
      updateUser({ fullName: res.profile.fullName, email: res.profile.email });
      setInfoSaved(res.message || 'Profile updated.');
    } catch (err) {
      setInfoError(err?.message || 'Unable to save profile.');
    } finally {
      setInfoSaving(false);
    }
  }

  async function persistPreferences(nextTz, nextFormat, nextReminder) {
    setPrefError('');
    setPrefSaved('');
    setPrefSaving(true);
    try {
      const res = await profileApi.updatePreferences({
        timezone: nextTz,
        dateFormat: nextFormat,
        reminderPreference: nextReminder
      });
      hydrateFormFromProfile(res.profile);
      updateUser({ timezone: res.profile.timezone, dateFormat: res.profile.dateFormat });
      setPrefSaved(res.message || 'Preferences saved.');
    } catch (err) {
      setPrefError(err?.message || 'Unable to save preferences.');
    } finally {
      setPrefSaving(false);
    }
  }

  async function handleToggleNotification(key) {
    const next = { ...notifications, [key]: !notifications[key] };
    setNotifications(next);
    setNotifError('');
    setNotifSaved('');
    try {
      const res = await profileApi.updateNotifications(next);
      hydrateFormFromProfile(res.profile);
      setNotifSaved(res.message || 'Notification settings updated.');
    } catch (err) {
      setNotifications(notifications);
      setNotifError(err?.message || 'Unable to update notification settings.');
    }
  }

  async function persistPrivacy(nextVis, nextLevel) {
    setPrivError('');
    setPrivSaved('');
    try {
      const res = await profileApi.updatePrivacy({
        privacyVisibility: nextVis,
        privacyProgressLevel: nextLevel
      });
      hydrateFormFromProfile(res.profile);
      setPrivSaved(res.message || 'Privacy preferences saved.');
    } catch (err) {
      setPrivError(err?.message || 'Unable to save privacy preferences.');
    }
  }

  async function handleExportData() {
    setExportMsg('');
    setPrivError('');
    setExporting(true);
    try {
      const payload = await profileApi.exportData();
      if (typeof window !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'goalsync-account-data.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      }
      setExportMsg('Personal data archive generated and downloaded.');
    } catch (err) {
      setPrivError(err?.message || 'Unable to export account data.');
    } finally {
      setExporting(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwError('');
    setPwSaved('');

    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPwError('Use at least 8 characters with at least one letter and one number.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await profileApi.changePassword({
        currentPassword,
        newPassword,
        confirmNewPassword
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwSaved(res.message || 'Password updated.');
      await loadSettings();
    } catch (err) {
      setPwError(err?.message || 'Unable to update password.');
    } finally {
      setPwSaving(false);
    }
  }

  async function handleRevokeOtherSessions() {
    setSessionMsg('');
    setPwError('');
    setRevokingSessions(true);
    try {
      const res = await profileApi.revokeOtherSessions();
      setSessionMsg(res.message || 'All other sessions signed out.');
      await loadSettings();
    } catch (err) {
      setPwError(err?.message || 'Unable to sign out other sessions.');
    } finally {
      setRevokingSessions(false);
    }
  }

  async function handleConfirmDelete(payload) {
    setDeleteError('');
    setDeleteSubmitting(true);
    try {
      await profileApi.deleteAccount(payload);
      setDeleteOpen(false);
      clearSession();
      navigate('/sign-in', { replace: true });
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete account.');
    } finally {
      setDeleteSubmitting(false);
    }
  }

  const timeZoneOptions = buildTimeZoneOptions(timezone, detectedTz);
  const memberSinceText = profile?.createdAt
    ? `Member since ${formatUserDate(profile.createdAt, { dateFormat, timeZone: timezone })}`
    : 'Personal GoalSync account';

  const signOutButton = (
    <Button variant="secondary" loading={signingOut} onClick={handleSignOut}>
      Sign out
    </Button>
  );

  return (
    <AppShell
      topBadgeIcon="manage_accounts"
      topBadgeLabel="Account settings"
      topRightContent={signOutButton}
      maxWidthClass="max-w-5xl"
    >
      {/* Page Header */}
      <header className="flex flex-col gap-gutter-xs">
        <h1 data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface">
          Profile &amp; Settings
        </h1>
        <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
          Manage your personal details, reminders, privacy boundaries, and account security.
        </p>
      </header>

      {loading ? (
        <div
          role="status"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
        >
          Loading profile settings…
        </div>
      ) : loadError ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl flex flex-col items-start gap-gutter-md">
          <AlertBanner variant="error" className="w-full">
            {loadError}
          </AlertBanner>
          <Button
            variant="primary"
            onClick={() => {
              setLoading(true);
              loadSettings();
            }}
          >
            Retry
          </Button>
        </div>
      ) : (
        <>
          {/* Section Navigation */}
          <nav aria-label="Settings sections" className="flex items-center gap-gutter-xs flex-wrap border-b border-light-outline-variant pb-gutter-md">
            <a href="#sec-profile" className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md">
              Personal profile
            </a>
            <a href="#sec-preferences" className="px-gutter-md py-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md">
              Preferences
            </a>
            <a href="#sec-notifications" className="px-gutter-md py-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md">
              Notifications
            </a>
            <a href="#sec-privacy" className="px-gutter-md py-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md">
              Privacy
            </a>
            <a href="#sec-security" className="px-gutter-md py-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md">
              Security
            </a>
            <a href="#sec-account" className="px-gutter-md py-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md">
              Account
            </a>
          </nav>

          {/* 1. Personal Profile */}
          <section id="sec-profile" aria-labelledby="h-profile" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <header className="flex items-center justify-between gap-gutter-md flex-wrap">
              <div className="flex items-center gap-gutter-md">
                <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-headline text-title-md shrink-0">
                  <span>{getInitials(profile?.fullName || user?.fullName)}</span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h2 id="h-profile" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                    Personal profile
                  </h2>
                  <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                    {memberSinceText}
                  </span>
                </div>
              </div>
              {infoSaved && (
                <span id="profile-saved-msg" role="status" className="text-label-md text-light-success font-body">
                  {infoSaved}
                </span>
              )}
            </header>

            {infoError && <AlertBanner variant="error">{infoError}</AlertBanner>}

            <form id="profile-form" onSubmit={handleSaveProfileInfo} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="prof-name" className="font-body text-label-md text-light-on-surface">
                  Full name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="prof-email" className="font-body text-label-md text-light-on-surface">
                  Email
                </label>
                <input
                  id="prof-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" variant="primary" loading={infoSaving} loadingText="Saving…">
                  Save profile
                </Button>
              </div>
            </form>
          </section>

          {/* 2. Preferences */}
          <section id="sec-preferences" aria-labelledby="h-preferences" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-md flex-wrap">
              <h2 id="h-preferences" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                Preferences
              </h2>
              {prefSaved && (
                <span id="pref-saved-msg" role="status" className="text-label-md text-light-success font-body">
                  {prefSaved}
                </span>
              )}
            </div>

            {prefError && <AlertBanner variant="error">{prefError}</AlertBanner>}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="pref-tz" className="font-body text-label-md text-light-on-surface">
                  Time zone
                </label>
                <select
                  id="pref-tz"
                  disabled={prefSaving}
                  value={timezone}
                  onChange={(e) => {
                    const nextTz = e.target.value;
                    setTimezone(nextTz);
                    persistPreferences(nextTz, dateFormat, reminderPreference);
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  {timeZoneOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="pref-date" className="font-body text-label-md text-light-on-surface">
                  Date format
                </label>
                <select
                  id="pref-date"
                  disabled={prefSaving}
                  value={dateFormat}
                  onChange={(e) => {
                    const nextFmt = e.target.value;
                    setDateFormat(nextFmt);
                    persistPreferences(timezone, nextFmt, reminderPreference);
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  <option value="MMM D, YYYY">MMM D, YYYY (Dec 8, 2026)</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY (08/12/2026)</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-08)</option>
                </select>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="pref-reminder" className="font-body text-label-md text-light-on-surface">
                  Preferred reminder timing
                </label>
                <select
                  id="pref-reminder"
                  disabled={prefSaving}
                  value={reminderPreference}
                  onChange={(e) => {
                    const nextRem = e.target.value;
                    setReminderPreference(nextRem);
                    persistPreferences(timezone, dateFormat, nextRem);
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  <option value="15 minutes before activity">15 minutes before activity</option>
                  <option value="30 minutes before activity">30 minutes before activity</option>
                  <option value="Morning summary at 7:00 AM">Morning summary at 7:00 AM</option>
                </select>
              </div>
            </div>

            <p id="pref-preview" data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
              Sample date in {timezone}: {formatUserDate('2026-12-08', { dateFormat, timeZone: timezone })}. Changing timezone adjusts daily rollovers without rewriting past check-in history.
            </p>
          </section>

          {/* 3. Notification Settings */}
          <section id="sec-notifications" aria-labelledby="h-notifications" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
            <div className="flex items-start justify-between gap-gutter-md flex-wrap">
              <div className="flex flex-col gap-gutter-xs">
                <h2 id="h-notifications" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                  Notification settings
                </h2>
                <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                  Choose which in-app reminders and updates GoalSync prepares for you.
                </p>
              </div>
              {notifSaved && (
                <span id="notif-saved-msg" role="status" className="text-label-md text-light-success font-body">
                  {notifSaved}
                </span>
              )}
            </div>

            {notifError && <AlertBanner variant="error">{notifError}</AlertBanner>}

            <div className="flex flex-col divide-y divide-light-outline-variant">
              {[
                {
                  key: 'notifyUpcoming',
                  title: 'Upcoming activity reminders',
                  desc: 'Prompt before a scheduled routine begins.'
                },
                {
                  key: 'notifyMissed',
                  title: 'Missed commitment notifications',
                  desc: 'End-of-day check-in to log, reschedule, or skip unresolved items.'
                },
                {
                  key: 'notifyWeekly',
                  title: 'Weekly progress summaries',
                  desc: 'Weekly digest of adherence and optional reflection prompt.'
                },
                {
                  key: 'notifyPartner',
                  title: 'Accountability partner updates',
                  desc: 'Updates when your 1-on-1 partner checks in or sends encouragement.'
                },
                {
                  key: 'notifyCircles',
                  title: 'Group activity notifications',
                  desc: 'Updates on shared circle milestones and member progress notes.'
                }
              ].map((item) => (
                <label key={item.key} className="py-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-lg text-light-on-surface">{item.title}</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">{item.desc}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(notifications[item.key])}
                    onChange={() => handleToggleNotification(item.key)}
                    className="w-5 h-5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                </label>
              ))}
            </div>

            <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
              Channel status: In-app preferences are active.{' '}
              {capabilities.emailDelivery ? 'Email delivery enabled.' : 'Email and push delivery channels are not configured in this deployment.'}
            </p>
          </section>

          {/* 4. Privacy */}
          <section id="sec-privacy" aria-labelledby="h-privacy" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-md flex-wrap">
              <h2 id="h-privacy" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                Privacy
              </h2>
              {privSaved && (
                <span id="priv-saved-msg" role="status" className="text-label-md text-light-success font-body">
                  {privSaved}
                </span>
              )}
            </div>

            {privError && <AlertBanner variant="error">{privError}</AlertBanner>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="priv-visibility" className="font-body text-label-md text-light-on-surface">
                  Profile visibility
                </label>
                <select
                  id="priv-visibility"
                  value={privacyVisibility}
                  onChange={(e) => {
                    const nextVis = e.target.value;
                    setPrivacyVisibility(nextVis);
                    persistPrivacy(nextVis, privacyProgressLevel);
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                >
                  <option value="circles_and_partner">Circles &amp; partner only</option>
                  <option value="private">Completely private</option>
                </select>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="priv-progress" className="font-body text-label-md text-light-on-surface">
                  Shared progress permissions
                </label>
                <select
                  id="priv-progress"
                  disabled={privacyVisibility === 'private'}
                  value={privacyProgressLevel}
                  onChange={(e) => {
                    const nextLevel = e.target.value;
                    setPrivacyProgressLevel(nextLevel);
                    persistPrivacy(privacyVisibility, nextLevel);
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none disabled:opacity-50"
                >
                  <option value="status_only">Completion status only (no private notes)</option>
                  <option value="status_and_routine">Completion status &amp; routine name</option>
                </select>
              </div>
            </div>

            <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
              Private reflection notes, skipped-activity reasons, and unlinked routines remain hidden regardless of circle memberships. Selecting &ldquo;Completely private&rdquo; overrides individual circle sharing immediately.
            </p>

            <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Account data controls</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Download a JSON copy of your goals, routines, reflections, and check-in history.
                </span>
              </div>
              <Button id="btn-request-data" variant="secondary" loading={exporting} onClick={handleExportData}>
                Download data archive
              </Button>
            </div>
            {exportMsg && (
              <span id="data-request-msg" role="status" className="font-body text-body-sm text-light-success">
                {exportMsg}
              </span>
            )}
          </section>

          {/* 5. Account Security */}
          <section id="sec-security" aria-labelledby="h-security" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <h2 id="h-security" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
              Account security
            </h2>

            {pwError && <AlertBanner variant="error">{pwError}</AlertBanner>}
            {pwSaved && (
              <AlertBanner id="pw-saved-msg" variant="success">
                {pwSaved}
              </AlertBanner>
            )}

            <form id="pw-form" onSubmit={handleChangePassword} noValidate className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-end">
              <PasswordField
                id="pw-curr"
                name="currentPassword"
                label="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
              <PasswordField
                id="pw-new"
                name="newPassword"
                label="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
              />
              <PasswordField
                id="pw-confirm"
                name="confirmNewPassword"
                label="Confirm new password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Repeat new password"
                required
              />
              <div className="sm:col-span-3 flex justify-end">
                <Button type="submit" variant="secondary" loading={pwSaving} loadingText="Updating…">
                  Update password
                </Button>
              </div>
            </form>

            <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Active sessions</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {sessions.length} active {sessions.length === 1 ? 'session' : 'sessions'} recorded for this account
                  </span>
                </div>
                <Button
                  id="btn-revoke-sessions"
                  variant="secondary"
                  loading={revokingSessions}
                  onClick={handleRevokeOtherSessions}
                >
                  Sign out other sessions
                </Button>
              </div>

              {sessions.length > 0 && (
                <ul className="flex flex-col gap-gutter-xs">
                  {sessions.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low font-body text-body-sm"
                    >
                      <span className="text-light-on-surface truncate">
                        {s.userAgent}
                        {s.ipAddress ? ` · ${s.ipAddress}` : ''}
                      </span>
                      <span className="text-light-primary shrink-0">
                        {s.isCurrent ? 'Current session' : 'Active'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {sessionMsg && (
                <span id="sessions-msg" role="status" className="font-body text-body-sm text-light-success">
                  {sessionMsg}
                </span>
              )}
            </div>
          </section>

          {/* 6. Account Information & Danger Zone */}
          <section id="sec-account" aria-labelledby="h-account" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <h2 id="h-account" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
              Account information
            </h2>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-light-on-surface">Account status</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Personal accountability and circle features enabled
                </span>
              </div>
              <span className="self-start sm:self-auto px-gutter-sm py-gutter-xs rounded bg-light-success-container text-light-on-success-container font-body text-label-sm">
                {profile?.status || 'Active'}
              </span>
            </div>

            <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-light-error">Delete account</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Permanently remove your account, goals, routines, and recorded check-ins. This cannot be undone.
                </span>
              </div>
              <button
                id="btn-open-delete"
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setDeleteOpen(true);
                }}
                className="px-gutter-lg py-gutter-sm rounded bg-light-error text-light-on-error font-body text-label-md hover:opacity-90 shrink-0"
              >
                Delete account
              </button>
            </div>
          </section>
        </>
      )}

      <DeleteAccountModal
        open={deleteOpen}
        submitting={deleteSubmitting}
        serverError={deleteError}
        onClose={() => !deleteSubmitting && setDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}
