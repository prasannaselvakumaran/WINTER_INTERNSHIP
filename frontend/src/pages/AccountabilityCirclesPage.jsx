import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { circlesApi } from '../api/circlesApi.js';
import { formatUserDate } from '../utils/dateFormat.js';
import { AppShell } from '../layouts/AppShell.jsx';
import { AlertBanner, Button, StatusBadge } from '../design-system/index.js';
import { CreateCircleModal } from '../components/circles/CreateCircleModal.jsx';
import { JoinCircleModal } from '../components/circles/JoinCircleModal.jsx';
import { InviteMemberModal } from '../components/circles/InviteMemberModal.jsx';
import { CirclePrivacyModal } from '../components/circles/CirclePrivacyModal.jsx';
import { ReportCircleModal } from '../components/circles/ReportCircleModal.jsx';
import { LeaveCircleModal } from '../components/circles/LeaveCircleModal.jsx';
import { PartnerCard } from '../components/circles/PartnerCard.jsx';

export function AccountabilityCirclesPage() {
  const { user } = useAuth();
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedCircleId, setSelectedCircleId] = useState(null);

  const [feedback, setFeedback] = useState(null);
  const [partnerFeedback, setPartnerFeedback] = useState('');
  const [busyKey, setBusyKey] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinSubmitting, setJoinSubmitting] = useState(false);
  const [joinError, setJoinError] = useState('');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSentMessage, setInviteSentMessage] = useState('');

  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [privacySubmitting, setPrivacySubmitting] = useState(false);
  const [privacyError, setPrivacyError] = useState('');

  const [reportOpen, setReportOpen] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportSentMessage, setReportSentMessage] = useState('');

  const [leaveTargetCircle, setLeaveTargetCircle] = useState(null);
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveError, setLeaveError] = useState('');

  const [shareText, setShareText] = useState('');
  const [shareError, setShareError] = useState('');
  const [shareSubmitting, setShareSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Accountability Circles — GoalSync';
  }, []);

  const loadWorkspace = useCallback(async (preferredCircleId = null) => {
    setLoadError('');
    try {
      const data = await circlesApi.getWorkspace();
      setWorkspace(data);
      const list = data?.circles || [];
      setSelectedCircleId((prev) => {
        const candidate = preferredCircleId ?? prev;
        if (candidate && list.some((c) => c.id === candidate)) {
          return candidate;
        }
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setLoadError(err?.message || 'Unable to load Accountability Circles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const circles = workspace?.circles || [];
  const pendingInvitations = workspace?.pendingInvitations || [];
  const userRoutines = workspace?.userRoutines || [];
  const selectedCircle =
    circles.find((c) => c.id === selectedCircleId) || circles[0] || null;

  async function handleCreateCircle(payload) {
    setCreateError('');
    setCreateSubmitting(true);
    try {
      const res = await circlesApi.createCircle(payload);
      setCreateOpen(false);
      await loadWorkspace(res.circle.id);
      setFeedback({
        variant: 'success',
        message: `Created circle "${res.circle.name}". Sharing defaults to private until you opt in.`
      });
    } catch (err) {
      setCreateError(err?.message || 'Unable to create circle.');
    } finally {
      setCreateSubmitting(false);
    }
  }

  async function handleJoinByCode(inviteCode) {
    setJoinError('');
    setJoinSubmitting(true);
    try {
      const res = await circlesApi.joinByCode(inviteCode);
      setJoinOpen(false);
      await loadWorkspace(res.circleId);
      setFeedback({ variant: 'success', message: res.message });
    } catch (err) {
      setJoinError(err?.message || 'Unable to join with that invitation code.');
    } finally {
      setJoinSubmitting(false);
    }
  }

  async function handleRespondInvite(inv, decision) {
    setFeedback(null);
    setBusyKey(`inv-${inv.id}`);
    try {
      const res = await circlesApi.respondToInvitation(inv.id, decision);
      await loadWorkspace(res.accepted ? res.circleId : null);
      setFeedback({ variant: 'success', message: res.message });
    } catch (err) {
      setFeedback({ variant: 'error', message: err?.message || 'Unable to respond to invitation.' });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleInviteMember(email) {
    if (!selectedCircle) return;
    setInviteError('');
    setInviteSentMessage('');
    setInviteSubmitting(true);
    try {
      const res = await circlesApi.inviteMember(selectedCircle.id, email);
      setInviteSentMessage(res.message);
      await loadWorkspace(selectedCircle.id);
    } catch (err) {
      setInviteError(err?.message || 'Unable to send invitation.');
    } finally {
      setInviteSubmitting(false);
    }
  }

  async function handleCancelInvite(invitationId) {
    if (!selectedCircle) return;
    setInviteError('');
    setInviteSubmitting(true);
    try {
      await circlesApi.cancelInvitation(selectedCircle.id, invitationId);
      await loadWorkspace(selectedCircle.id);
    } catch (err) {
      setInviteError(err?.message || 'Unable to cancel invitation.');
    } finally {
      setInviteSubmitting(false);
    }
  }

  async function handleSavePrivacy(payload) {
    if (!selectedCircle) return;
    setPrivacyError('');
    setPrivacySubmitting(true);
    try {
      const res = await circlesApi.updatePrivacy(selectedCircle.id, payload);
      setPrivacyOpen(false);
      await loadWorkspace(selectedCircle.id);
      setFeedback({ variant: 'success', message: res.message });
    } catch (err) {
      setPrivacyError(err?.message || 'Unable to save privacy preferences.');
    } finally {
      setPrivacySubmitting(false);
    }
  }

  async function handleShareUpdate(e) {
    e.preventDefault();
    if (!selectedCircle) return;
    if (!shareText.trim()) {
      setShareError('Enter a short update to share.');
      return;
    }
    setShareError('');
    setShareSubmitting(true);
    try {
      const res = await circlesApi.shareUpdate(selectedCircle.id, shareText.trim());
      setShareText('');
      await loadWorkspace(selectedCircle.id);
      setFeedback({ variant: 'success', message: res.message });
    } catch (err) {
      setShareError(err?.message || 'Unable to share update.');
    } finally {
      setShareSubmitting(false);
    }
  }

  async function handleInteraction(circleId, targetUserId, type) {
    setFeedback(null);
    setPartnerFeedback('');
    setBusyKey(`int-${targetUserId}-${type}`);
    try {
      const res = await circlesApi.sendInteraction(circleId, { type, targetUserId });
      setPartnerFeedback(res.message);
      setFeedback({ variant: 'success', message: res.message });
      await loadWorkspace(selectedCircle?.id);
    } catch (err) {
      setFeedback({ variant: 'error', message: err?.message || 'Unable to send message.' });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSetPartner(circleId, memberUserId) {
    setFeedback(null);
    setPartnerFeedback('');
    setBusyKey(`partner-${memberUserId}`);
    try {
      const res = await circlesApi.setPartner(circleId, memberUserId);
      setPartnerFeedback(res.message);
      await loadWorkspace(circleId);
    } catch (err) {
      setFeedback({ variant: 'error', message: err?.message || 'Unable to set partner.' });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemovePartner() {
    setFeedback(null);
    setBusyKey('remove-partner');
    try {
      const res = await circlesApi.removePartner();
      setPartnerFeedback('');
      setFeedback({ variant: 'success', message: res.message });
      await loadWorkspace(selectedCircle?.id);
    } catch (err) {
      setFeedback({ variant: 'error', message: err?.message || 'Unable to unpair partner.' });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemoveMember(memberUserId) {
    if (!selectedCircle) return;
    setFeedback(null);
    setBusyKey(`remove-member-${memberUserId}`);
    try {
      const res = await circlesApi.removeMember(selectedCircle.id, memberUserId);
      setFeedback({ variant: 'success', message: res.message });
      await loadWorkspace(selectedCircle.id);
    } catch (err) {
      setFeedback({ variant: 'error', message: err?.message || 'Unable to remove member.' });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleConfirmLeave() {
    if (!leaveTargetCircle) return;
    setLeaveError('');
    setLeaveSubmitting(true);
    try {
      const res = await circlesApi.leaveCircle(leaveTargetCircle.id);
      setLeaveTargetCircle(null);
      await loadWorkspace(null);
      setFeedback({ variant: 'success', message: res.message });
    } catch (err) {
      setLeaveError(err?.message || 'Unable to leave circle.');
    } finally {
      setLeaveSubmitting(false);
    }
  }

  async function handleReportSubmit(payload) {
    if (!selectedCircle) return;
    setReportError('');
    setReportSentMessage('');
    setReportSubmitting(true);
    try {
      const res = await circlesApi.reportCircle(selectedCircle.id, payload);
      setReportSentMessage(res.message);
    } catch (err) {
      setReportError(err?.message || 'Unable to submit report.');
    } finally {
      setReportSubmitting(false);
    }
  }

  const goToTodayLink = (
    <Link
      to="/today"
      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        today
      </span>
      <span data-design-text-token="label-md">Go to Today</span>
    </Link>
  );

  return (
    <AppShell topBadgeIcon="verified_user" topBadgeLabel="Explicit sharing controls" topRightContent={goToTodayLink}>
      {/* Page Header */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 data-design-text-token="headline-lg" className="font-headline text-headline-lg text-light-on-surface">
            Accountability Circles
          </h1>
          <p data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
            Stay consistent with trusted partners and small groups. You choose exactly what you share.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm flex-wrap shrink-0">
          <button
            id="btn-join-invite"
            type="button"
            onClick={() => {
              setJoinError('');
              setJoinOpen(true);
            }}
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span data-design-text-token="label-lg">Join with Invitation</span>
          </button>
          <button
            id="btn-create-circle"
            type="button"
            onClick={() => {
              setCreateError('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              add
            </span>
            <span data-design-text-token="label-lg">Create Circle</span>
          </button>
        </div>
      </section>

      {feedback && (
        <AlertBanner id="circles-feedback" variant={feedback.variant}>
          {feedback.message}
        </AlertBanner>
      )}

      {/* Pending Invitations Banners */}
      {pendingInvitations.length > 0 && (
        <div className="flex flex-col gap-gutter-sm">
          {pendingInvitations.map((inv) => {
            const busy = busyKey === `inv-${inv.id}`;
            return (
              <section
                key={inv.id}
                id={`pending-invite-banner-${inv.id}`}
                aria-label={`Pending invitation to ${inv.circleName}`}
                className="p-gutter-lg rounded-xl border border-light-outline-variant bg-light-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md shadow-sm"
              >
                <div className="flex items-start gap-gutter-md">
                  <span className="material-symbols-outlined text-title-md text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                    mail
                  </span>
                  <div className="flex flex-col gap-gutter-xs">
                    <span data-design-text-token="label-lg" className="font-body text-label-lg text-light-on-surface">
                      Invitation to join &ldquo;{inv.circleName}&rdquo;
                    </span>
                    <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                      Invited by {inv.inviterName} · {inv.memberCount} {inv.memberCount === 1 ? 'member' : 'members'} · Shared objective: {inv.circleObjective}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-sm shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespondInvite(inv, 'decline')}
                    className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low disabled:opacity-60"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespondInvite(inv, 'accept')}
                    className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container disabled:opacity-60"
                  >
                    Accept invitation
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
        >
          Loading Accountability Circles…
        </div>
      ) : loadError ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl flex flex-col items-start gap-gutter-md">
          <AlertBanner variant="error" className="w-full">
            {loadError}
          </AlertBanner>
          <Button variant="primary" onClick={() => loadWorkspace()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-xl items-start">
          {/* Left Column: My Circles + 1-on-1 Accountability Partner */}
          <div className="xl:col-span-5 flex flex-col gap-gutter-lg">
            <section aria-labelledby="my-circles-heading" className="flex flex-col gap-gutter-md">
              <h2 id="my-circles-heading" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                My circles
              </h2>

              {circles.length === 0 ? (
                <div
                  id="circles-empty-state"
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md"
                >
                  <span className="material-symbols-outlined text-headline-lg text-light-on-surface-variant" aria-hidden="true">
                    groups
                  </span>
                  <div className="flex flex-col gap-gutter-xs">
                    <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                      No circles yet
                    </h3>
                    <p data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                      Create a small circle or join with an invitation code. Your personal routines remain private until you opt in.
                    </p>
                  </div>
                </div>
              ) : (
                <div id="circles-list" className="flex flex-col gap-gutter-md">
                  {circles.map((c) => {
                    const active = selectedCircle?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={active ? 'true' : 'false'}
                        onClick={() => setSelectedCircleId(c.id)}
                        className={
                          active
                            ? 'w-full text-left bg-light-surface-container-lowest border-2 border-light-primary rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
                            : 'w-full text-left bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg shadow-sm hover:border-light-primary/60 flex flex-col gap-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary'
                        }
                      >
                        <div className="flex items-center justify-between gap-gutter-sm w-full">
                          <span className="font-headline text-title-md text-light-on-surface">{c.name}</span>
                          <span className="px-gutter-sm py-gutter-xs rounded bg-light-success-container text-light-on-success-container font-body text-label-sm">
                            {c.status}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {c.memberCount} {c.memberCount === 1 ? 'member' : 'members'} · {c.objective}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant truncate max-w-full">
                          {c.recentSummary}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <PartnerCard
              partner={workspace?.partner || null}
              busy={Boolean(busyKey)}
              feedbackMessage={partnerFeedback}
              onEncourage={(circleId, targetId) => handleInteraction(circleId, targetId, 'encouragement')}
              onRequestUpdate={(circleId, targetId) => handleInteraction(circleId, targetId, 'update_request')}
              onRemovePartner={handleRemovePartner}
            />
          </div>

          {/* Right Column: Selected Circle Details */}
          <section className="xl:col-span-7 flex flex-col gap-gutter-lg">
            {!selectedCircle ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                Create or accept an invitation to a circle to inspect shared commitments, members, and explicit privacy controls.
              </div>
            ) : (
              <article
                data-component-id="card-circle-detail"
                data-component-type="card"
                data-component-variant="elevated"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-xl"
              >
                {/* Circle Header */}
                <header className="flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <span id="cd-members-badge" data-design-text-token="label-sm" className="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
                        {selectedCircle.memberCount} {selectedCircle.memberCount === 1 ? 'member' : 'members'}
                      </span>
                      <span id="cd-status-badge" data-design-text-token="label-sm" className="px-gutter-sm py-gutter-xs rounded bg-light-success-container text-light-on-success-container font-body text-label-sm">
                        {selectedCircle.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
                      {selectedCircle.viewerRole === 'CREATOR' && (
                        <button
                          id="btn-invite-members"
                          type="button"
                          onClick={() => {
                            setInviteError('');
                            setInviteSentMessage('');
                            setInviteOpen(true);
                          }}
                          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low"
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            person_add
                          </span>
                          <span data-design-text-token="label-md">Invite members</span>
                        </button>
                      )}
                      <button
                        id="btn-privacy-settings"
                        type="button"
                        onClick={() => {
                          setPrivacyError('');
                          setPrivacyOpen(true);
                        }}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          shield
                        </span>
                        <span data-design-text-token="label-md">Privacy controls</span>
                      </button>
                      <button
                        id="btn-report-circle"
                        type="button"
                        onClick={() => {
                          setReportError('');
                          setReportSentMessage('');
                          setReportOpen(true);
                        }}
                        className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-body text-label-md hover:bg-light-surface-container-low"
                      >
                        Report
                      </button>
                      <button
                        id="btn-leave-circle"
                        type="button"
                        onClick={() => {
                          setLeaveError('');
                          setLeaveTargetCircle(selectedCircle);
                        }}
                        className="px-gutter-md py-gutter-xs rounded text-light-error font-body text-label-md hover:bg-light-error-container/40"
                      >
                        Leave circle
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <h2 id="cd-title" data-design-text-token="headline-md" className="font-headline text-headline-md text-light-on-surface">
                      {selectedCircle.name}
                    </h2>
                    <p id="cd-purpose" data-design-text-token="body-md" className="font-body text-body-md text-light-on-surface-variant text-pretty">
                      {selectedCircle.purpose}
                    </p>
                  </div>
                </header>

                {/* Shared Objective & Permitted Progress Summary */}
                <div className="p-gutter-lg rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                    <div className="flex items-center gap-gutter-xs">
                      <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                        flag
                      </span>
                      <span id="cd-challenge-title" data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                        {selectedCircle.challengeTitle || selectedCircle.objective}
                      </span>
                    </div>
                    {selectedCircle.challengeStartDate && selectedCircle.challengeEndDate && (
                      <span data-design-text-token="label-sm" className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                        {selectedCircle.challengeStartDate} – {selectedCircle.challengeEndDate}
                      </span>
                    )}
                  </div>
                  <p id="cd-challenge-rules" data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                    {selectedCircle.challengeRules || `Shared objective: ${selectedCircle.objective}`}
                  </p>
                  <div className="flex items-center justify-between gap-gutter-sm flex-wrap pt-gutter-xs border-t border-light-outline-variant/60">
                    <span data-design-text-token="body-sm" className="font-body text-body-sm text-light-on-surface-variant">
                      Permitted 7-day check-ins:{' '}
                      {selectedCircle.sharedProgressSummary.sharingMembersCount} sharing{' '}
                      {selectedCircle.sharedProgressSummary.sharingMembersCount === 1 ? 'member' : 'members'} ·{' '}
                      {selectedCircle.sharedProgressSummary.qualifyingCheckinsCount} completed of{' '}
                      {selectedCircle.sharedProgressSummary.sharedCheckinsCount} shared check-ins
                    </span>
                  </div>
                </div>

                {/* Members */}
                <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
                  <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                    Members
                  </h3>
                  <div id="cd-members-list" className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    {selectedCircle.members.map((m) => (
                      <div
                        key={m.userId}
                        className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs"
                      >
                        <div className="flex items-center justify-between gap-gutter-xs">
                          <span className="font-body text-label-lg text-light-on-surface">
                            {m.isSelf ? `${m.fullName} (You)` : m.fullName}
                          </span>
                          {m.isPartner && (
                            <span className="px-gutter-xs py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
                              Partner
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {m.summaryNote}
                        </span>

                        {m.permittedCheckins && m.permittedCheckins.length > 0 && (
                          <ul className="flex flex-col gap-gutter-xs mt-gutter-xs pt-gutter-xs border-t border-light-outline-variant/60">
                            {m.permittedCheckins.slice(0, 3).map((chk) => (
                              <li key={chk.occurrenceId} className="flex items-center justify-between gap-gutter-xs text-body-sm">
                                <span className="text-light-on-surface truncate">
                                  {chk.routineName}
                                  {chk.goalTitle ? ` (${chk.goalTitle})` : ''}
                                </span>
                                <StatusBadge status={chk.status} />
                              </li>
                            ))}
                          </ul>
                        )}

                        {!m.isSelf && (
                          <div className="flex items-center gap-gutter-xs mt-gutter-xs flex-wrap">
                            {!m.isPartner && (
                              <button
                                type="button"
                                disabled={Boolean(busyKey)}
                                onClick={() => handleSetPartner(selectedCircle.id, m.userId)}
                                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-body text-label-sm hover:bg-light-surface-container"
                              >
                                Set as partner
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => handleInteraction(selectedCircle.id, m.userId, 'encouragement')}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-sm hover:bg-light-surface-container"
                            >
                              Encourage
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => handleInteraction(selectedCircle.id, m.userId, 'update_request')}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-body text-label-sm hover:bg-light-surface-container"
                            >
                              Request update
                            </button>
                            {selectedCircle.viewerRole === 'CREATOR' && (
                              <button
                                type="button"
                                disabled={Boolean(busyKey)}
                                onClick={() => handleRemoveMember(m.userId)}
                                className="px-gutter-sm py-gutter-xs rounded text-light-error font-body text-label-sm hover:bg-light-error-container/40 ml-auto"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Voluntary Shared Updates + Timeline */}
                <div className="flex flex-col gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
                  <h3 data-design-text-token="title-md" className="font-headline text-title-md text-light-on-surface">
                    Shared progress &amp; timeline
                  </h3>

                  {shareError && <AlertBanner variant="error">{shareError}</AlertBanner>}

                  <form id="share-update-form" onSubmit={handleShareUpdate} className="flex flex-col sm:flex-row gap-gutter-sm">
                    <label htmlFor="share-update-input" className="sr-only">
                      Share a progress update with this circle
                    </label>
                    <input
                      id="share-update-input"
                      type="text"
                      value={shareText}
                      onChange={(e) => {
                        setShareText(e.target.value);
                        if (shareError) setShareError('');
                      }}
                      placeholder="Share a voluntary update (e.g., Completed 20 min reading)"
                      className="flex-1 px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={shareSubmitting}
                      className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container shrink-0 disabled:opacity-60"
                    >
                      {shareSubmitting ? 'Sharing…' : 'Share update'}
                    </button>
                  </form>

                  <ul id="cd-timeline" className="flex flex-col gap-gutter-sm">
                    {selectedCircle.timeline.length === 0 ? (
                      <li className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm text-light-on-surface-variant">
                        No updates shared in this circle yet.
                      </li>
                    ) : (
                      selectedCircle.timeline.map((t) => (
                        <li
                          key={t.id}
                          className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs"
                        >
                          <div className="flex items-center justify-between gap-gutter-sm">
                            <span className="font-body text-label-md text-light-on-surface">{t.authorName}</span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {t.createdAt
                                ? formatUserDate(t.createdAt, {
                                    dateFormat: user?.dateFormat,
                                    timeZone: user?.timezone
                                  })
                                : ''}
                            </span>
                          </div>
                          <span className="font-body text-body-sm text-light-on-surface-variant">{t.content}</span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </article>
            )}
          </section>
        </div>
      )}

      <CreateCircleModal
        open={createOpen}
        submitting={createSubmitting}
        serverError={createError}
        onClose={() => !createSubmitting && setCreateOpen(false)}
        onSubmit={handleCreateCircle}
      />

      <JoinCircleModal
        open={joinOpen}
        submitting={joinSubmitting}
        serverError={joinError}
        onClose={() => !joinSubmitting && setJoinOpen(false)}
        onSubmit={handleJoinByCode}
      />

      <InviteMemberModal
        open={inviteOpen}
        circle={selectedCircle}
        submitting={inviteSubmitting}
        serverError={inviteError}
        sentMessage={inviteSentMessage}
        onClose={() => !inviteSubmitting && setInviteOpen(false)}
        onInvite={handleInviteMember}
        onCancelInvite={handleCancelInvite}
      />

      <CirclePrivacyModal
        open={privacyOpen}
        circle={selectedCircle}
        userRoutines={userRoutines}
        submitting={privacySubmitting}
        serverError={privacyError}
        onClose={() => !privacySubmitting && setPrivacyOpen(false)}
        onSave={handleSavePrivacy}
      />

      <ReportCircleModal
        open={reportOpen}
        circle={selectedCircle}
        submitting={reportSubmitting}
        serverError={reportError}
        sentMessage={reportSentMessage}
        onClose={() => !reportSubmitting && setReportOpen(false)}
        onSubmit={handleReportSubmit}
      />

      <LeaveCircleModal
        circle={leaveTargetCircle}
        submitting={leaveSubmitting}
        serverError={leaveError}
        onClose={() => !leaveSubmitting && setLeaveTargetCircle(null)}
        onConfirm={handleConfirmLeave}
      />
    </AppShell>
  );
}
