import { useCallback, useEffect, useState } from 'react';
import { createCareOffer, fetchOpportunities } from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  Modal,
  Select,
  StatusBanner,
  TextArea,
} from './ui';

const PAGE_SIZE = 6;

const STATUS_BADGE = {
  pending: 'warning',
  accepted: 'info',
  active: 'success',
  completed: 'success',
};

export default function ExploreOpportunities({
  user = null,
  onPromptSignIn = null,
  onOpenRequest = null,
}) {
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [date, setDate] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');

  // Modals
  const [detailItem, setDetailItem] = useState(null);
  const [respondItem, setRespondItem] = useState(null);
  const [offerMessage, setOfferMessage] = useState('');
  const [offerError, setOfferError] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);

  const loadPage = useCallback(
    async (offset = 0, append = false) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const res = await fetchOpportunities({
          q: search.trim(),
          date,
          location,
          status,
          sort,
          limit: PAGE_SIZE,
          offset,
        });
        const list = res.opportunities || [];
        setItems((prev) => {
          if (!append) return list;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...list.filter((item) => !seen.has(item.id))];
        });
        setLocations(res.locations || []);
        setTotal(res.total ?? 0);
        setHasMore(Boolean(res.hasMore));
        setNextOffset(res.nextOffset);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load opportunities right now.'
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [search, date, location, status, sort]
  );

  useEffect(() => {
    const timer = setTimeout(() => loadPage(0, false), 180);
    return () => clearTimeout(timer);
  }, [loadPage]);

  const hasFilters = Boolean(search || date || location || status || sort !== 'newest');

  function clearFilters() {
    setSearch('');
    setDate('');
    setLocation('');
    setStatus('');
    setSort('newest');
  }

  function handleRespondClick(item) {
    if (!user) {
      onPromptSignIn?.(item);
      return;
    }
    setRespondItem(item);
    setOfferMessage('');
    setOfferError('');
  }

  async function handleSendOffer(event) {
    event.preventDefault();
    if (!respondItem) return;
    setSendingOffer(true);
    setOfferError('');
    try {
      await createCareOffer(respondItem.id, offerMessage);
      setNotice(`Your offer for "${respondItem.title}" has been sent.`);
      setRespondItem(null);
      setOfferMessage('');
      await loadPage(0, false);
    } catch (err) {
      setOfferError(
        err instanceof Error ? err.message : 'Could not send offer.'
      );
    } finally {
      setSendingOffer(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Search, Sort & Filters */}
      <Card>
        <CardBody>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '0.75rem',
              alignItems: 'end',
            }}
          >
            <Input
              label="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, help type, age..."
            />
            <Input
              label="Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <Select
              label="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              options={[
                { value: '', label: 'All locations' },
                ...locations.map((loc) => ({ value: loc, label: loc })),
              ]}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'pending', label: 'Open / Pending' },
                { value: 'accepted', label: 'Accepted' },
                { value: 'active', label: 'Active' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
            <Select
              label="Sort by"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              options={[
                { value: 'newest', label: 'Newest first' },
                { value: 'date_asc', label: 'Soonest date' },
                { value: 'duration_desc', label: 'Longest duration' },
                { value: 'duration_asc', label: 'Shortest duration' },
              ]}
            />
          </div>
          <div className="ds-row" style={{ justifyContent: 'space-between' }}>
            <span className="ds-field__hint">
              Showing {items.length} of {total}{' '}
              {total === 1 ? 'opportunity' : 'opportunities'}
            </span>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      {notice && (
        <StatusBanner tone="success" onDismiss={() => setNotice('')}>
          {notice}
        </StatusBanner>
      )}

      {loading && <LoadingBlock message="Loading childcare opportunities..." />}

      {!loading && error && (
        <ErrorState
          title="Could not load opportunities"
          description={error}
          action={
            <Button variant="danger" onClick={() => loadPage(0, false)}>
              Retry
            </Button>
          }
        />
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          icon="🔍"
          title={
            hasFilters
              ? 'No opportunities match your filters'
              : 'No childcare requests posted yet'
          }
          description={
            hasFilters
              ? 'Try clearing or widening your search, date, location, or status filters.'
              : 'When parents post new childcare requests, they will appear here automatically.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && items.length > 0 && (
        <>
          <div className="lp-grid-3">
            {items.map((item) => {
              const canCaregiverRespond =
                user?.role === 'caregiver' &&
                item.status === 'pending' &&
                !item.alreadyOffered;

              return (
                <Card key={item.id} interactive>
                  <CardHeader>
                    <span className="ds-badge ds-badge--info">
                      {item.helpType}
                    </span>
                    <span
                      className={`ds-badge ds-badge--${
                        STATUS_BADGE[item.status] || 'info'
                      }`}
                    >
                      {item.status}
                    </span>
                  </CardHeader>
                  <CardBody>
                    <h3 className="ds-section-title">{item.title}</h3>
                    <p className="ds-subtitle">
                      {item.description || 'Details available when you view this request.'}
                    </p>
                    <div className="lp-meta-row">
                      <span>📍 {item.neighbourhood}</span>
                      <span>🗓️ {item.dateTime}</span>
                      <span>
                        ⏱️ {item.durationHours}h · {item.numChildren}{' '}
                        {item.numChildren === 1 ? 'child' : 'children'} (
                        {item.childAge})
                      </span>
                    </div>
                  </CardBody>
                  <CardFooter>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onOpenRequest ? onOpenRequest(item.id) : setDetailItem(item)
                      }
                    >
                      View Details
                    </Button>
                    {item.alreadyOffered ? (
                      <span className="ds-badge ds-badge--success">
                        Offer sent
                      </span>
                    ) : canCaregiverRespond ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleRespondClick(item)}
                      >
                        Respond
                      </Button>
                    ) : !user && item.status === 'pending' ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleRespondClick(item)}
                      >
                        Respond
                      </Button>
                    ) : null}
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          {hasMore && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Button
                variant="secondary"
                loading={loadingMore}
                onClick={() => loadPage(nextOffset ?? items.length, true)}
              >
                Load More Opportunities
              </Button>
            </div>
          )}
        </>
      )}

      {/* Details Modal */}
      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.title || 'Opportunity details'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDetailItem(null)}>
              Close
            </Button>
            {detailItem &&
              detailItem.status === 'pending' &&
              !detailItem.alreadyOffered &&
              (!user || user.role === 'caregiver') && (
                <Button
                  variant="primary"
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    handleRespondClick(target);
                  }}
                >
                  Respond to Request
                </Button>
              )}
          </>
        }
      >
        {detailItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="ds-row">
              <span className="ds-badge ds-badge--info">
                {detailItem.helpType}
              </span>
              <span
                className={`ds-badge ds-badge--${
                  STATUS_BADGE[detailItem.status] || 'info'
                }`}
              >
                {detailItem.status}
              </span>
              {detailItem.parentVerified && (
                <span className="ds-badge ds-badge--success">
                  ✓ Verified parent
                </span>
              )}
            </div>
            {detailItem.description && <p>{detailItem.description}</p>}
            <div
              style={{
                display: 'grid',
                gap: '0.45rem',
                fontSize: '0.9rem',
                padding: '0.85rem',
                borderRadius: '10px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-default)',
              }}
            >
              <div>
                <strong>Posted by:</strong> {detailItem.parentName}
              </div>
              <div>
                <strong>Schedule:</strong> {detailItem.dateTime} (
                {detailItem.durationHours}h)
              </div>
              <div>
                <strong>Neighbourhood:</strong> {detailItem.neighbourhood}
              </div>
              <div>
                <strong>Children:</strong> {detailItem.numChildren} (
                {detailItem.childAge})
              </div>
              {detailItem.notes && (
                <div>
                  <strong>Special notes:</strong> {detailItem.notes}
                </div>
              )}
            </div>
            <span className="ds-field__hint">
              Private contact details are shared only after an offer is accepted.
            </span>
          </div>
        )}
      </Modal>

      {/* Respond / Send Offer Modal (caregiver) */}
      <Modal
        open={Boolean(respondItem)}
        onClose={() => !sendingOffer && setRespondItem(null)}
        title={
          respondItem ? `Respond to: ${respondItem.title}` : 'Send offer'
        }
        footer={
          <>
            <Button
              variant="secondary"
              disabled={sendingOffer}
              onClick={() => setRespondItem(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="explore-offer-form"
              loading={sendingOffer}
            >
              Send Offer
            </Button>
          </>
        }
      >
        <form
          id="explore-offer-form"
          className="ds-reg-form"
          onSubmit={handleSendOffer}
          noValidate
        >
          {offerError && <StatusBanner tone="error">{offerError}</StatusBanner>}
          {respondItem && (
            <p className="ds-subtitle">
              {respondItem.parentName} · {respondItem.dateTime} ·{' '}
              {respondItem.neighbourhood}
            </p>
          )}
          <TextArea
            label="Message to parent"
            value={offerMessage}
            onChange={(e) => {
              setOfferMessage(e.target.value);
              if (offerError) setOfferError('');
            }}
            placeholder="Share your availability and why you'd be a great fit..."
            required
          />
        </form>
      </Modal>
    </div>
  );
}
