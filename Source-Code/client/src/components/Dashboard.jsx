import { useEffect, useState } from 'react';
import { fetchRoleDashboard, logoutUser } from '../api.js';
import ParentDashboard from './ParentDashboard.jsx';
import CaregiverDashboard from './CaregiverDashboard.jsx';
import ProfileModal from './ProfileModal.jsx';
import CommunityDirectory from './CommunityDirectory.jsx';
import ConnectionsView from './ConnectionsView.jsx';
import ExploreOpportunities from './ExploreOpportunities.jsx';
import ExploreCaregivers from './ExploreCaregivers.jsx';
import MessagesView from './MessagesView.jsx';
import AvailabilityCalendar from './AvailabilityCalendar.jsx';
import SafetyPrivacyView from './SafetyPrivacyView.jsx';
import AdminConsole from './AdminConsole.jsx';
import NotificationBell from './NotificationBell.jsx';
import RequestDetailsPage from './RequestDetailsPage.jsx';
import { Button, StatusBanner } from './ui';

const ROLE_META = {
  parent: {
    label: 'Parent',
    badgeTone: 'info',
    title: 'Parent Dashboard',
    subtitle: 'Manage your family care needs and connect with trusted caregivers.',
  },
  caregiver: {
    label: 'Caregiver',
    badgeTone: 'success',
    title: 'Caregiver Dashboard',
    subtitle: 'Browse neighbourhood requests and track the support you provide.',
  },
  admin: {
    label: 'Administrator',
    badgeTone: 'warning',
    title: 'Administrator Console',
    subtitle: 'Oversee registered parents, caregivers, safety reports, and platform health.',
  },
};

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'explore', label: 'Requests' },
  { key: 'caregivers', label: 'Caregivers' },
  { key: 'calendar', label: 'Calendar' },
  { key: 'directory', label: 'Directory' },
  { key: 'connections', label: 'Connections' },
  { key: 'messages', label: 'Messages' },
  { key: 'safety', label: 'Safety' },
];

export default function Dashboard({ user, onLoggedOut, onUserUpdated }) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [previousView, setPreviousView] = useState('dashboard');

  const meta = ROLE_META[user.role] || ROLE_META.parent;

  useEffect(() => {
    // Warm up role dashboard for non-admin roles if needed
    if (user.role === 'admin') {
      fetchRoleDashboard('admin').catch(() => {});
    }
  }, [user.role]);

  function openRequestDetails(requestId) {
    setPreviousView(activeView);
    setSelectedRequestId(requestId);
    setActiveView('request');
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setLoggingOut(false);
      onLoggedOut?.();
    }
  }

  return (
    <div className="lp-shell">
      <header className="lp-nav">
        <div className="lp-container lp-nav__inner" style={{ flexWrap: 'wrap', paddingTop: '0.45rem', paddingBottom: '0.45rem' }}>
          <button
            type="button"
            className="lp-brand"
            style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
            onClick={() => setActiveView('dashboard')}
          >
            <span className="lp-brand__mark" aria-hidden="true">
              ♥
            </span>
            <span>CareConnect</span>
          </button>

          <div className="ds-row">
            <NotificationBell />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setProfileOpen(true)}
            >
              Profile
            </Button>
            <span className={`ds-badge ds-badge--${meta.badgeTone}`}>
              {meta.label}
            </span>
            <Button
              variant="secondary"
              size="sm"
              loading={loggingOut}
              onClick={handleLogout}
            >
              Log Out
            </Button>
          </div>
        </div>

        <div
          className="lp-container"
          style={{
            display: 'flex',
            gap: '0.35rem',
            overflowX: 'auto',
            paddingBottom: '0.55rem',
          }}
        >
          {NAV_ITEMS.map((item) => (
            <Button
              key={item.key}
              variant={activeView === item.key ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setActiveView(item.key)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </header>

      <main className="ds-page">
        <div className="ds-header">
          <div className="ds-row" style={{ gap: '0.85rem' }}>
            {user.photo ? (
              <img
                src={user.photo}
                alt={user.fullName}
                className="ds-photo-preview"
              />
            ) : (
              <div className="ds-photo-placeholder" aria-hidden="true">
                {user.role === 'admin' ? '🛡️' : user.role === 'caregiver' ? '🤝' : '👪'}
              </div>
            )}
            <div>
              <h1 className="ds-title">{meta.title}</h1>
              <p className="ds-subtitle">{meta.subtitle}</p>
            </div>
          </div>
        </div>

        {profileNotice && (
          <StatusBanner tone="info" onDismiss={() => setProfileNotice('')}>
            {profileNotice}
          </StatusBanner>
        )}

        {activeView === 'request' && selectedRequestId ? (
          <RequestDetailsPage
            requestId={selectedRequestId}
            onBack={() => {
              setSelectedRequestId(null);
              setActiveView(previousView || 'dashboard');
            }}
          />
        ) : activeView === 'explore' ? (
          <ExploreOpportunities
            user={user}
            onOpenRequest={openRequestDetails}
          />
        ) : activeView === 'caregivers' ? (
          <ExploreCaregivers user={user} />
        ) : activeView === 'calendar' ? (
          <AvailabilityCalendar user={user} />
        ) : activeView === 'directory' ? (
          <CommunityDirectory signedIn />
        ) : activeView === 'connections' ? (
          <ConnectionsView
            onBrowseDirectory={() => setActiveView('directory')}
          />
        ) : activeView === 'messages' ? (
          <MessagesView currentUser={user} />
        ) : activeView === 'safety' ? (
          <SafetyPrivacyView />
        ) : user.role === 'parent' ? (
          <ParentDashboard
            user={user}
            onOpenRequest={openRequestDetails}
          />
        ) : user.role === 'caregiver' ? (
          <CaregiverDashboard
            user={user}
            onOpenRequest={openRequestDetails}
          />
        ) : (
          <AdminConsole />
        )}
      </main>

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        onUpdated={(updatedUser, passwordChanged) => {
          onUserUpdated?.(updatedUser);
          setProfileNotice(
            passwordChanged
              ? 'Profile and password updated successfully.'
              : 'Profile saved successfully.'
          );
        }}
      />
    </div>
  );
}
