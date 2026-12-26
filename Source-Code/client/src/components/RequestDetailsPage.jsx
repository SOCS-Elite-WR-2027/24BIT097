import { useCallback, useEffect, useState } from 'react';
import {
  createCareOffer,
  deleteCareRequest,
  fetchRequestDetails,
  respondToOffer,
  submitReview,
  updateRequestLifecycle,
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
  Select,
  StatusBanner,
  TextArea,
} from './ui';
import CareRequestModal from './CareRequestModal.jsx';

const STATUS_BADGE = {
  pending: 'warning',
  accepted: 'info',
  active: 'success',
  completed: 'success',
};

export default function RequestDetailsPage({
  requestId,
  onBack,
  onPromptSignIn,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Parent modals
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Caregiver offer modal
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerMessage, setOfferMessage] = useState('');
  const [offerError, setOfferError] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);

  // Review modal (after completed exchange)
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchRequestDetails(requestId);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load request details.'
      );
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleStatus(nextStatus) {
    setError('');
    try {
      await updateRequestLifecycle(requestId, nextStatus);
      setNotice(`Request moved to ${nextStatus.replace('_', ' ')}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  async function handleSubmitReview(event) {
    event.preventDefault();
    setReviewSaving(true);
    setError('');
    try {
      const res = await submitReview({
        requestId,
        rating: Number(reviewRating),
        comment: reviewComment,
      });
      setReviewOpen(false);
      setReviewComment('');
      setNotice(res.message || 'Review submitted!');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setReviewSaving(false);
    }
  }

  async function handleOfferRespond(offerId, decision) {
    setError('');
    try {
      await respondToOffer(offerId, decision);
      setNotice(
        decision === 'accept'
          ? 'Caregiver offer accepted!'
          : 'Offer declined.'
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to respond.');
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError('');
    try {
      await deleteCareRequest(requestId);
      onBack?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete.');
      setDeleting(false);
    }
  }

  async function handleSendOffer(event) {
    event.preventDefault();
    setSendingOffer(true);
    setOfferError('');
    try {
      await createCareOffer(requestId, offerMessage);
      setOfferOpen(false);
      setOfferMessage('');
      setNotice('Your offer has been sent to the parent.');
      await load();
    } catch (err) {
      setOfferError(
        err instanceof Error ? err.message : 'Could not send offer.'
      );
    } finally {
      setSendingOffer(false);
    }
  }

  if (loading && !data) {
    return <LoadingBlock message="Loading request details..." />;
  }

  if (error && !data) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div>
          <Button variant="ghost" size="sm" onClick={onBack}>
            ← Back
          </Button>
        </div>
        <ErrorState
          title="Could not open request"
          description={error}
          action={
            <Button variant="danger" onClick={load}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const req = data.request;
  const parent = data.parent;
  const viewer = data.viewer;
  const offers = data.offers || [];
  const myOffer = data.myOffer;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="ds-row" style={{ justifyContent: 'space-between' }}>
        <Button variant="ghost" size="sm" onClick={onBack}>
          ← Back
        </Button>
        <div className="ds-row">
          <span className="ds-badge ds-badge--info">{req.help_type}</span>
          <span
            className={`ds-badge ds-badge--${STATUS_BADGE[req.status] || 'info'}`}
          >
            {req.status}
          </span>
        </div>
      </div>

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

      <div className="ds-grid-2" style={{ alignItems: 'start' }}>
        {/* Full Request Details */}
        <Card>
          <CardHeader>
            <h1 className="ds-title" style={{ fontSize: '1.45rem' }}>
              {req.title}
            </h1>
          </CardHeader>
          <CardBody>
            <p className="ds-subtitle">
              {req.description || 'No additional description provided.'}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.85rem',
                padding: '1rem',
                borderRadius: '10px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-default)',
              }}
            >
              <div className="ds-stat">
                <span className="ds-stat__label">Schedule</span>
                <span className="ds-stat__value">{req.date_time}</span>
              </div>
              <div className="ds-stat">
                <span className="ds-stat__label">Duration</span>
                <span className="ds-stat__value">{req.duration_hours} hours</span>
              </div>
              <div className="ds-stat">
                <span className="ds-stat__label">Children</span>
                <span className="ds-stat__value">
                  {req.num_children} ({req.child_age})
                </span>
              </div>
              <div className="ds-stat">
                <span className="ds-stat__label">Neighbourhood</span>
                <span className="ds-stat__value">{req.neighbourhood}</span>
              </div>
              <div className="ds-stat">
                <span className="ds-stat__label">Help Needed</span>
                <span className="ds-stat__value">{req.help_type}</span>
              </div>
              <div className="ds-stat">
                <span className="ds-stat__label">Status</span>
                <span className="ds-stat__value">{req.status}</span>
              </div>
            </div>

            {req.notes && (
              <div>
                <h3 className="ds-section-title" style={{ marginBottom: '0.35rem' }}>
                  Special Notes
                </h3>
                <p className="ds-subtitle">{req.notes}</p>
              </div>
            )}

            {/* Role-Aware Action Bar */}
            <div
              className="ds-row"
              style={{
                borderTop: '1px solid var(--border-default)',
                paddingTop: '1rem',
              }}
            >
              {viewer.isOwner ? (
                <>
                  {req.status === 'accepted' && (
                    <Button
                      variant="primary"
                      onClick={() => handleStatus('in_progress')}
                    >
                      Start Exchange
                    </Button>
                  )}
                  {(req.status === 'active' || req.status === 'in_progress') && (
                    <Button
                      variant="primary"
                      onClick={() => handleStatus('completed')}
                    >
                      Mark Completed
                    </Button>
                  )}
                  {req.status === 'completed' && (
                    <Button
                      variant="secondary"
                      onClick={() => setReviewOpen(true)}
                    >
                      Leave Review
                    </Button>
                  )}
                  {['pending', 'accepted'].includes(req.status) && (
                    <Button
                      variant="ghost"
                      onClick={() => handleStatus('cancelled')}
                    >
                      Cancel Exchange
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    onClick={() => setEditOpen(true)}
                  >
                    Edit Request
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => setDeleteOpen(true)}
                  >
                    Delete Request
                  </Button>
                </>
              ) : viewer.canRespond ? (
                <Button variant="primary" onClick={() => setOfferOpen(true)}>
                  Send Offer to Help
                </Button>
              ) : myOffer ? (
                <div className="ds-row">
                  <StatusBanner tone="info">
                    Your offer status: <strong>{myOffer.status}</strong> — “
                    {myOffer.message}”
                  </StatusBanner>
                  {myOffer.status === 'accepted' && req.status === 'completed' && (
                    <Button variant="secondary" onClick={() => setReviewOpen(true)}>
                      Leave Review
                    </Button>
                  )}
                </div>
              ) : viewer.role === 'guest' && req.status === 'pending' ? (
                <Button variant="primary" onClick={onPromptSignIn}>
                  Sign In to Respond
                </Button>
              ) : (
                <span className="ds-field__hint">
                  No actions available for this request.
                </span>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Parent Summary Card */}
        <Card>
          <CardHeader>
            <h2 className="ds-section-title">About the Parent</h2>
            <span
              className={`ds-badge ${
                parent.verified ? 'ds-badge--success' : 'ds-badge--warning'
              }`}
            >
              {parent.verified ? '✓ Verified' : 'Pending review'}
            </span>
          </CardHeader>
          <CardBody>
            <div className="ds-row" style={{ gap: '0.75rem' }}>
              {parent.photo ? (
                <img
                  src={parent.photo}
                  alt={parent.fullName}
                  className="ds-photo-preview"
                />
              ) : (
                <div className="ds-photo-placeholder" aria-hidden="true">
                  👪
                </div>
              )}
              <div>
                <strong>{parent.fullName}</strong>
                <span className="ds-list__meta">📍 {parent.neighbourhood}</span>
              </div>
            </div>
            <p className="ds-subtitle">
              {parent.bio || 'Local parent looking for trusted community care.'}
            </p>
            <span className="ds-field__hint">
              Private contact details are protected until an offer is accepted.
            </span>
          </CardBody>
        </Card>
      </div>

      {/* Owner-only Offers Section */}
      {viewer.isOwner && (
        <Card>
          <CardHeader>
            <h2 className="ds-section-title">Caregiver Offers</h2>
            <span className="ds-badge ds-badge--info">
              {offers.length} total
            </span>
          </CardHeader>
          <CardBody>
            {offers.length === 0 ? (
              <EmptyState
                icon="🤝"
                title="No offers yet"
                description="Caregivers who respond to this request will appear here."
              />
            ) : (
              <ul className="ds-list">
                {offers.map((offer) => (
                  <li className="ds-list__item" key={offer.id}>
                    <div>
                      <strong>{offer.caregiver_name}</strong>
                      <span className="ds-subtitle" style={{ display: 'block' }}>
                        {offer.message}
                      </span>
                      <span className="ds-list__meta">{offer.created_at}</span>
                    </div>
                    <div className="ds-row">
                      {offer.status === 'pending' ? (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleOfferRespond(offer.id, 'accept')}
                          >
                            Accept
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleOfferRespond(offer.id, 'decline')}
                          >
                            Decline
                          </Button>
                        </>
                      ) : (
                        <span
                          className={`ds-badge ds-badge--${
                            offer.status === 'accepted' ? 'success' : 'danger'
                          }`}
                        >
                          {offer.status}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      )}

      {/* Parent Edit Modal */}
      {viewer.isOwner && (
        <CareRequestModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          existingRequest={req}
          defaultNeighbourhood={req.neighbourhood}
          onSaved={() => {
            setNotice('Request updated.');
            load();
          }}
        />
      )}

      {/* Parent Delete Confirmation */}
      <Modal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Delete childcare request?"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p>
          Permanently delete <strong>{req.title}</strong>? Any pending caregiver
          offers for this request will also be removed.
        </p>
      </Modal>

      {/* Caregiver Offer Modal */}
      <Modal
        open={offerOpen}
        onClose={() => !sendingOffer && setOfferOpen(false)}
        title={`Send offer: ${req.title}`}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={sendingOffer}
              onClick={() => setOfferOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="detail-offer-form"
              loading={sendingOffer}
            >
              Send Offer
            </Button>
          </>
        }
      >
        <form
          id="detail-offer-form"
          className="ds-reg-form"
          onSubmit={handleSendOffer}
          noValidate
        >
          {offerError && <StatusBanner tone="error">{offerError}</StatusBanner>}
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

      {/* Review Modal */}
      <Modal
        open={reviewOpen}
        onClose={() => !reviewSaving && setReviewOpen(false)}
        title="Leave a review"
        footer={
          <>
            <Button variant="secondary" disabled={reviewSaving} onClick={() => setReviewOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="review-form" loading={reviewSaving}>
              Submit Review
            </Button>
          </>
        }
      >
        <form id="review-form" className="ds-reg-form" onSubmit={handleSubmitReview}>
          <Select
            label="Rating"
            value={reviewRating}
            onChange={(e) => setReviewRating(e.target.value)}
            options={[
              { value: '5', label: '5 ★ — Excellent' },
              { value: '4', label: '4 ★ — Great' },
              { value: '3', label: '3 ★ — Good' },
              { value: '2', label: '2 ★ — Fair' },
              { value: '1', label: '1 ★ — Needs improvement' },
            ]}
          />
          <TextArea
            label="Written feedback"
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Share how the exchange went..."
          />
        </form>
      </Modal>
    </div>
  );
}
