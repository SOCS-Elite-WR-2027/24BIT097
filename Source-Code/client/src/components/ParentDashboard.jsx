import { useCallback, useEffect, useState } from 'react';
import {
  deleteCareRequest,
  fetchRoleDashboard,
  markAllNotificationsRead,
  respondToOffer,
  updateRequestStatus,
} from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Modal,
  StatusBanner,
} from './ui';
import CareRequestModal from './CareRequestModal.jsx';

const STATUS_BADGE = {
  pending: 'warning',
  accepted: 'info',
  active: 'success',
  completed: 'success',
};

export default function ParentDashboard({ user, onOpenRequest }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Create / Edit / Delete request modals
  const [postOpen, setPostOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(null);
  const [deletingRequest, setDeletingRequest] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchRoleDashboard('parent');
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load your parent dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleConfirmDelete() {
    if (!deletingRequest) return;
    setDeleting(true);
    setError('');
    try {
      await deleteCareRequest(deletingRequest.id);
      setNotice(`Deleted "${deletingRequest.title}".`);
      setDeletingRequest(null);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete request.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleStatusChange(id, nextStatus) {
    setError('');
    try {
      await updateRequestStatus(id, nextStatus);
      setNotice(`Exchange marked as ${nextStatus}.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  async function handleOfferDecision(offerId, decision) {
    setError('');
    try {
      await respondToOffer(offerId, decision);
      setNotice(
        decision === 'accept'
          ? 'Caregiver offer accepted! The exchange is now confirmed.'
          : 'Offer declined.'
      );
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to respond to offer.');
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead();
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update notifications.'
      );
    }
  }

  const firstName = user.fullName?.split(' ')[0] || 'Parent';

  if (loading && !data) {
    return <LoadingBlock message="Loading your parent dashboard..." />;
  }

  if (error && !data) {
    return (
      <ErrorState
        title="Could not load dashboard"
        description={error}
        action={
          <Button variant="danger" onClick={loadDashboard}>
            Retry
          </Button>
        }
      />
    );
  }

  const stats = data?.stats || {
    total: 0,
    pending: 0,
    accepted: 0,
    active: 0,
    completed: 0,
  };
  const requests = data?.requests || [];
  const offers = data?.offers || [];
  const updates = data?.updates || [];
  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Welcome Banner + Quick Action */}
      <Card>
        <CardBody>
          <div className="ds-header">
            <div>
              <h2 className="ds-section-title" style={{ fontSize: '1.3rem' }}>
                Welcome back, {firstName}
              </h2>
              <p className="ds-subtitle">
                Here is a quick overview of your childcare exchanges in{' '}
                <strong>{user.neighbourhood}</strong>.
              </p>
            </div>
            <div className="ds-row">
              <Button variant="secondary" onClick={loadDashboard} loading={loading}>
                Refresh
              </Button>
              <Button variant="primary" onClick={() => setPostOpen(true)}>
                + Post New Request
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {notice && (
        <StatusBanner tone="success" onDismiss={() => setNotice('')}>
          {notice}
        </StatusBanner>
      )}
      {error && (
        <StatusBanner tone="error" onDismiss={() => setError('')}>
          {error}
        </StatusBanner>
      )}

      {/* 5 Exchange Status Counters */}
      <div className="ds-grid-stats-5">
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Total</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.total}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Pending</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.pending}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Accepted</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.accepted}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Active</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.active}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Completed</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.completed}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Main 2-column area: Exchanges + New Offers */}
      <div className="ds-grid-2">
        <Card>
          <CardHeader>
            <h3 className="ds-section-title">My Childcare Exchanges</h3>
            <span className="ds-badge ds-badge--info">
              {requests.length} total
            </span>
          </CardHeader>
          <CardBody>
            {requests.length === 0 ? (
              <EmptyState
                icon="🧸"
                title="No exchanges yet"
                description="Post your first childcare request to start receiving offers from trusted caregivers."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setPostOpen(true)}
                  >
                    Post New Request
                  </Button>
                }
              />
            ) : (
              <ul className="ds-list">
                {requests.map((req) => (
                  <li className="ds-list__item" key={req.id}>
                    <div>
                      <strong>{req.title}</strong>
                      <span className="ds-list__meta">
                        {req.date_time} · {req.duration_hours}h ·{' '}
                        {req.num_children || 1}{' '}
                        {(req.num_children || 1) === 1 ? 'child' : 'children'} (
                        {req.child_age}) · {req.help_type || 'Babysitting'}
                      </span>
                      {req.description && (
                        <span className="ds-list__meta">{req.description}</span>
                      )}
                    </div>
                    <div className="ds-row">
                      <span
                        className={`ds-badge ds-badge--${
                          STATUS_BADGE[req.status] || 'info'
                        }`}
                      >
                        {req.status}
                      </span>
                      {req.status === 'accepted' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleStatusChange(req.id, 'active')}
                        >
                          Start
                        </Button>
                      )}
                      {req.status === 'active' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleStatusChange(req.id, 'completed')}
                        >
                          Complete
                        </Button>
                      )}
                      {onOpenRequest && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onOpenRequest(req.id)}
                        >
                          View
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingRequest(req);
                          setPostOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setDeletingRequest(req)}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="ds-section-title">New Offers from Caregivers</h3>
            <span
              className={`ds-badge ${
                offers.length > 0 ? 'ds-badge--warning' : 'ds-badge--info'
              }`}
            >
              {offers.length} waiting
            </span>
          </CardHeader>
          <CardBody>
            {offers.length === 0 ? (
              <EmptyState
                icon="🤝"
                title="No new offers right now"
                description="When a caregiver offers to help with one of your pending requests, it will appear here."
              />
            ) : (
              <ul className="ds-list">
                {offers.map((offer) => (
                  <li className="ds-list__item" key={offer.id}>
                    <div>
                      <strong>{offer.caregiver_name}</strong>
                      <span className="ds-list__meta">
                        For “{offer.request_title}” · {offer.request_date_time}
                      </span>
                      <span className="ds-subtitle" style={{ display: 'block' }}>
                        {offer.message}
                      </span>
                    </div>
                    <div className="ds-row">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleOfferDecision(offer.id, 'accept')}
                      >
                        Accept
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleOfferDecision(offer.id, 'decline')}
                      >
                        Decline
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Bottom 2-column area: Recent Updates + Notifications */}
      <div className="ds-grid-2">
        <Card>
          <CardHeader>
            <h3 className="ds-section-title">Recent Updates</h3>
          </CardHeader>
          <CardBody>
            {updates.length === 0 ? (
              <EmptyState
                icon="🕒"
                title="No recent activity"
                description="Updates will appear here as you post requests and manage offers."
              />
            ) : (
              <ul className="ds-list">
                {updates.map((upd) => (
                  <li className="ds-list__item" key={upd.id}>
                    <div>
                      <span>{upd.summary}</span>
                      <span className="ds-list__meta">{upd.created_at}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <div className="ds-row">
              <h3 className="ds-section-title">Notifications</h3>
              {unreadCount > 0 && (
                <span className="ds-badge ds-badge--warning">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={handleMarkAllRead}>
                Mark all read
              </Button>
            )}
          </CardHeader>
          <CardBody>
            {notifications.length === 0 ? (
              <EmptyState
                icon="🔔"
                title="You are all caught up"
                description="New confirmations, caregiver offers, and reminders will show up here."
              />
            ) : (
              <ul className="ds-list">
                {notifications.map((note) => (
                  <li className="ds-list__item" key={note.id}>
                    <div>
                      <strong>
                        {!note.isRead ? '• ' : ''}
                        {note.title}
                      </strong>
                      <span className="ds-list__meta">{note.message}</span>
                    </div>
                    <span className="ds-list__meta">{note.createdAt}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Create / Edit Childcare Request Modal (with confirmation step) */}
      <CareRequestModal
        open={postOpen}
        onClose={() => {
          setPostOpen(false);
          setEditingRequest(null);
        }}
        existingRequest={editingRequest}
        defaultNeighbourhood={user.neighbourhood || ''}
        onSaved={(mode) => {
          setNotice(
            mode === 'updated'
              ? 'Childcare request updated.'
              : 'New childcare request posted.'
          );
          loadDashboard();
        }}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRequest)}
        onClose={() => !deleting && setDeletingRequest(null)}
        title="Delete childcare request?"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setDeletingRequest(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              onClick={handleConfirmDelete}
            >
              Delete
            </Button>
          </>
        }
      >
        <p>
          Are you sure you want to delete{' '}
          <strong>{deletingRequest?.title}</strong>? Any pending caregiver offers
          for this post will also be removed.
        </p>
      </Modal>
    </div>
  );
}
