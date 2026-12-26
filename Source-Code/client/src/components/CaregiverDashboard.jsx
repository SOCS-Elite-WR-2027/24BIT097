import { useCallback, useEffect, useState } from 'react';
import {
  createCareOffer,
  deleteAvailability,
  fetchRoleDashboard,
  shareAvailability,
} from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  Modal,
  StatusBanner,
  TextArea,
} from './ui';

const OFFER_BADGE = {
  pending: 'warning',
  accepted: 'success',
  declined: 'danger',
};

export default function CaregiverDashboard({ user, onOpenRequest }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Share Availability Modal
  const [availOpen, setAvailOpen] = useState(false);
  const [availSubmitting, setAvailSubmitting] = useState(false);
  const [availError, setAvailError] = useState('');
  const [availFields, setAvailFields] = useState({});
  const [availForm, setAvailForm] = useState({
    dayDate: '',
    timeSlot: '',
    neighbourhood: user.neighbourhood || '',
    notes: '',
  });

  // Send Offer Modal
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [offerMessage, setOfferMessage] = useState('');
  const [offerError, setOfferError] = useState('');
  const [offerSubmitting, setOfferSubmitting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchRoleDashboard('caregiver');
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load your caregiver dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleShareAvailability(event) {
    event.preventDefault();
    setAvailSubmitting(true);
    setAvailError('');
    setAvailFields({});
    try {
      await shareAvailability(availForm);
      setAvailOpen(false);
      setAvailForm({
        dayDate: '',
        timeSlot: '',
        neighbourhood: user.neighbourhood || '',
        notes: '',
      });
      setNotice('Your availability has been shared.');
      await loadDashboard();
    } catch (err) {
      setAvailFields(err?.fields || {});
      setAvailError(
        err instanceof Error ? err.message : 'Could not share availability.'
      );
    } finally {
      setAvailSubmitting(false);
    }
  }

  async function handleRemoveAvailability(id) {
    setError('');
    try {
      await deleteAvailability(id);
      setNotice('Availability slot removed.');
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not remove availability.'
      );
    }
  }

  async function handleSendOffer(event) {
    event.preventDefault();
    if (!selectedRequest) return;

    setOfferSubmitting(true);
    setOfferError('');
    try {
      await createCareOffer(selectedRequest.id, offerMessage);
      setNotice(`Offer sent for "${selectedRequest.title}".`);
      setSelectedRequest(null);
      setOfferMessage('');
      await loadDashboard();
    } catch (err) {
      setOfferError(
        err instanceof Error ? err.message : 'Could not send offer.'
      );
    } finally {
      setOfferSubmitting(false);
    }
  }

  const firstName = user.fullName?.split(' ')[0] || 'Caregiver';

  if (loading && !data) {
    return <LoadingBlock message="Loading your caregiver dashboard..." />;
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
    totalOffers: 0,
    openRequests: 0,
    pendingReplies: 0,
    active: 0,
    completed: 0,
  };
  const openRequests = data?.openRequests || [];
  const myOffers = data?.myOffers || [];
  const calendar = data?.calendar || [];
  const updates = data?.updates || [];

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
                Browse open parent requests, manage offers, and keep your
                schedule up to date in <strong>{user.neighbourhood}</strong>.
              </p>
            </div>
            <div className="ds-row">
              <Button variant="secondary" onClick={loadDashboard} loading={loading}>
                Refresh
              </Button>
              <Button variant="primary" onClick={() => setAvailOpen(true)}>
                + Share Availability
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

      {/* 5 Overview Counters */}
      <div className="ds-grid-stats-5">
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Total Offers</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.totalOffers}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Open Requests</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.openRequests}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Pending Replies</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {stats.pendingReplies}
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

      {/* Main 2-column grid: Open Requests + My Offers */}
      <div className="ds-grid-2">
        <Card>
          <CardHeader>
            <h3 className="ds-section-title">Open Requests from Parents</h3>
            <span className="ds-badge ds-badge--info">
              {openRequests.length} open
            </span>
          </CardHeader>
          <CardBody>
            {openRequests.length === 0 ? (
              <EmptyState
                icon="🌟"
                title="No open requests right now"
                description="Share your availability so nearby families know when you can help."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setAvailOpen(true)}
                  >
                    Share Availability
                  </Button>
                }
              />
            ) : (
              <ul className="ds-list">
                {openRequests.map((req) => (
                  <li className="ds-list__item" key={req.id}>
                    <div>
                      <strong>{req.title}</strong>
                      <span className="ds-list__meta">
                        {req.parent_name} · {req.date_time} · {req.duration_hours}h
                        · Ages {req.child_age}
                      </span>
                      <span className="ds-list__meta">
                        📍 {req.neighbourhood}
                      </span>
                    </div>
                    <div className="ds-row">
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
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setSelectedRequest(req);
                          setOfferMessage('');
                          setOfferError('');
                        }}
                      >
                        Send Offer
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
            <h3 className="ds-section-title">My Offers &amp; Exchanges</h3>
            <span className="ds-badge ds-badge--info">
              {myOffers.length} total
            </span>
          </CardHeader>
          <CardBody>
            {myOffers.length === 0 ? (
              <EmptyState
                icon="✉️"
                title="No offers sent yet"
                description="Send an offer on an open parent request to get started."
              />
            ) : (
              <ul className="ds-list">
                {myOffers.map((offer) => (
                  <li className="ds-list__item" key={offer.id}>
                    <div>
                      <strong>{offer.request_title}</strong>
                      <span className="ds-list__meta">
                        {offer.parent_name} · {offer.date_time} ·{' '}
                        {offer.duration_hours}h
                      </span>
                    </div>
                    <div className="ds-row">
                      <span
                        className={`ds-badge ds-badge--${
                          OFFER_BADGE[offer.offer_status] || 'info'
                        }`}
                      >
                        {offer.offer_status === 'pending'
                          ? 'Awaiting reply'
                          : offer.offer_status}
                      </span>
                      {offer.offer_status === 'accepted' && (
                        <span className="ds-badge ds-badge--info">
                          {offer.request_status}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Bottom 2-column grid: Calendar Preview + Recent Activity */}
      <div className="ds-grid-2">
        <Card>
          <CardHeader>
            <h3 className="ds-section-title">Calendar Preview</h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAvailOpen(true)}
            >
              + Add slot
            </Button>
          </CardHeader>
          <CardBody>
            {calendar.length === 0 ? (
              <EmptyState
                icon="📅"
                title="Your schedule is clear"
                description="Confirmed exchanges and shared availability slots will appear here."
              />
            ) : (
              <ul className="ds-list">
                {calendar.map((entry) => (
                  <li className="ds-list__item" key={entry.id}>
                    <div>
                      <strong>{entry.title}</strong>
                      <span className="ds-list__meta">
                        {entry.when} · {entry.detail}
                      </span>
                    </div>
                    <div className="ds-row">
                      <span
                        className={`ds-badge ds-badge--${
                          entry.kind === 'exchange' ? 'success' : 'info'
                        }`}
                      >
                        {entry.kind === 'exchange' ? entry.status : 'available'}
                      </span>
                      {entry.kind === 'availability' && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            handleRemoveAvailability(entry.availabilityId)
                          }
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="ds-section-title">Recent Activity</h3>
          </CardHeader>
          <CardBody>
            {updates.length === 0 ? (
              <EmptyState
                icon="🕒"
                title="No recent activity"
                description="Your offers and shared availability updates will show up here."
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
      </div>

      {/* Share Availability Modal */}
      <Modal
        open={availOpen}
        onClose={() => !availSubmitting && setAvailOpen(false)}
        title="Share your availability"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={availSubmitting}
              onClick={() => setAvailOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="share-availability-form"
              loading={availSubmitting}
            >
              Save Availability
            </Button>
          </>
        }
      >
        <form
          id="share-availability-form"
          className="ds-reg-form"
          onSubmit={handleShareAvailability}
          noValidate
        >
          {availError && <StatusBanner tone="error">{availError}</StatusBanner>}
          <div className="ds-reg-row">
            <Input
              label="Day or date"
              value={availForm.dayDate}
              onChange={(e) => {
                setAvailForm((prev) => ({ ...prev, dayDate: e.target.value }));
                setAvailFields((prev) => ({ ...prev, dayDate: '' }));
              }}
              placeholder="e.g. Saturday, Dec 26"
              error={availFields.dayDate}
              required
            />
            <Input
              label="Time slot"
              value={availForm.timeSlot}
              onChange={(e) => {
                setAvailForm((prev) => ({ ...prev, timeSlot: e.target.value }));
                setAvailFields((prev) => ({ ...prev, timeSlot: '' }));
              }}
              placeholder="e.g. 2:00 PM – 6:00 PM"
              error={availFields.timeSlot}
              required
            />
          </div>
          <Input
            label="Neighbourhood"
            value={availForm.neighbourhood}
            onChange={(e) => {
              setAvailForm((prev) => ({
                ...prev,
                neighbourhood: e.target.value,
              }));
              setAvailFields((prev) => ({ ...prev, neighbourhood: '' }));
            }}
            error={availFields.neighbourhood}
            required
          />
          <TextArea
            label="Notes (optional)"
            value={availForm.notes}
            onChange={(e) =>
              setAvailForm((prev) => ({ ...prev, notes: e.target.value }))
            }
            placeholder="Preferred ages, experience, or travel radius..."
          />
        </form>
      </Modal>

      {/* Send Offer Modal */}
      <Modal
        open={Boolean(selectedRequest)}
        onClose={() => !offerSubmitting && setSelectedRequest(null)}
        title={
          selectedRequest ? `Offer help: ${selectedRequest.title}` : 'Send offer'
        }
        footer={
          <>
            <Button
              variant="secondary"
              disabled={offerSubmitting}
              onClick={() => setSelectedRequest(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="send-offer-form"
              loading={offerSubmitting}
            >
              Send Offer
            </Button>
          </>
        }
      >
        <form
          id="send-offer-form"
          className="ds-reg-form"
          onSubmit={handleSendOffer}
          noValidate
        >
          {offerError && <StatusBanner tone="error">{offerError}</StatusBanner>}
          {selectedRequest && (
            <p className="ds-subtitle">
              {selectedRequest.parent_name} · {selectedRequest.date_time} ·{' '}
              {selectedRequest.duration_hours}h · {selectedRequest.neighbourhood}
            </p>
          )}
          <TextArea
            label="Message to parent"
            value={offerMessage}
            onChange={(e) => {
              setOfferMessage(e.target.value);
              if (offerError) setOfferError('');
            }}
            placeholder="Introduce yourself and confirm your availability..."
            required
          />
        </form>
      </Modal>
    </div>
  );
}
