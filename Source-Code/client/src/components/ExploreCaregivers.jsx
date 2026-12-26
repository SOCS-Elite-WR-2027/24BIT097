import { useCallback, useEffect, useState } from 'react';
import {
  createCaregiverOffer,
  deleteCaregiverOffer,
  fetchCaregiverOffers,
  updateCaregiverOffer,
} from '../api.js';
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

const EMPTY_FORM = {
  title: '',
  offerDate: '',
  startTime: '14:00',
  endTime: '17:00',
  neighbourhood: '',
  experience: '',
  skills: '',
  preferredAges: '',
  notes: '',
};

export default function ExploreCaregivers({ user = null }) {
  const [offers, setOffers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [q, setQ] = useState('');
  const [location, setLocation] = useState('');
  const [date, setDate] = useState('');
  const [age, setAge] = useState('');

  // Post/edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCaregiverOffers({ q: q.trim(), location, date, age: age.trim() });
      setOffers(res.offers || []);
      setLocations(res.locations || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load caregiver offers.');
    } finally {
      setLoading(false);
    }
  }, [q, location, date, age]);

  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      neighbourhood: user?.neighbourhood || '',
      experience: user?.experience || '',
      skills: user?.skills || '',
    });
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(offer) {
    setEditing(offer);
    setForm({
      title: offer.title,
      offerDate: offer.offerDate,
      startTime: offer.startTime,
      endTime: offer.endTime,
      neighbourhood: offer.neighbourhood,
      experience: offer.experience,
      skills: offer.skills,
      preferredAges: offer.preferredAges,
      notes: offer.notes,
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await updateCaregiverOffer(editing.id, form);
        setNotice('Offer updated.');
      } else {
        await createCaregiverOffer(form);
        setNotice('Offer of help posted.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save offer.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(offer) {
    try {
      await deleteCaregiverOffer(offer.id);
      setNotice(`Removed "${offer.title}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove offer.');
    }
  }

  const hasFilters = Boolean(q || location || date || age);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <Card>
        <CardBody>
          <div className="ds-header">
            <div>
              <h2 className="ds-section-title" style={{ fontSize: '1.25rem' }}>
                Explore Caregivers
              </h2>
              <p className="ds-subtitle">
                Browse offers of help posted by local caregivers with verified badges and ratings.
              </p>
            </div>
            {user?.role === 'caregiver' && (
              <Button variant="primary" onClick={openCreate}>
                + Post Offer of Help
              </Button>
            )}
          </div>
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
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, skill, or title..."
            />
            <Select
              label="Neighbourhood"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              options={[
                { value: '', label: 'All neighbourhoods' },
                ...locations.map((loc) => ({ value: loc, label: loc })),
              ]}
            />
            <Input
              label="Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <Input
              label="Preferred ages"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="e.g. 3–8"
            />
          </div>
          {hasFilters && (
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQ('');
                  setLocation('');
                  setDate('');
                  setAge('');
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {notice && (
        <StatusBanner tone="success" onDismiss={() => setNotice('')}>
          {notice}
        </StatusBanner>
      )}
      {loading && <LoadingBlock message="Loading caregiver offers..." />}
      {!loading && error && (
        <ErrorState
          title="Could not load offers"
          description={error}
          action={<Button variant="danger" onClick={load}>Retry</Button>}
        />
      )}
      {!loading && !error && offers.length === 0 && (
        <EmptyState
          icon="🤝"
          title="No caregiver offers found"
          description={
            hasFilters
              ? 'Try widening your filters.'
              : 'Caregivers can post their availability and skills here.'
          }
        />
      )}

      {!loading && !error && offers.length > 0 && (
        <div className="lp-grid-3">
          {offers.map((offer) => (
            <Card key={offer.id} interactive>
              <CardHeader>
                <div className="ds-row" style={{ gap: '0.5rem' }}>
                  <strong>{offer.caregiverName}</strong>
                  {offer.caregiverVerified && (
                    <span className="ds-badge ds-badge--success">✓ Verified</span>
                  )}
                </div>
                {offer.avgRating !== null && (
                  <span className="ds-badge ds-badge--warning">
                    ★ {offer.avgRating} ({offer.reviewCount})
                  </span>
                )}
              </CardHeader>
              <CardBody>
                <h3 className="ds-section-title">{offer.title}</h3>
                <div className="lp-meta-row">
                  <span>📅 {offer.offerDate}</span>
                  <span>
                    🕒 {offer.startTime} – {offer.endTime}
                  </span>
                  <span>📍 {offer.neighbourhood}</span>
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', display: 'grid', gap: '0.25rem' }}>
                  {offer.experience && <div><strong>Experience:</strong> {offer.experience}</div>}
                  {offer.skills && <div><strong>Skills:</strong> {offer.skills}</div>}
                  {offer.preferredAges && <div><strong>Preferred ages:</strong> {offer.preferredAges}</div>}
                  {offer.notes && <div>{offer.notes}</div>}
                </div>
              </CardBody>
              {user?.id === offer.caregiverId && (
                <CardFooter>
                  <Button variant="secondary" size="sm" onClick={() => openEdit(offer)}>
                    Edit
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => handleDelete(offer)}>
                    Remove
                  </Button>
                </CardFooter>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? 'Edit offer of help' : 'Post an offer of help'}
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="cg-help-offer-form" loading={saving}>
              {editing ? 'Save Changes' : 'Post Offer'}
            </Button>
          </>
        }
      >
        <form id="cg-help-offer-form" className="ds-reg-form" onSubmit={handleSave} noValidate>
          {formError && <StatusBanner tone="error">{formError}</StatusBanner>}
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g. Weekend Art & Reading Care"
            required
          />
          <div className="ds-reg-row">
            <Input
              label="Date"
              type="date"
              value={form.offerDate}
              onChange={(e) => setForm((p) => ({ ...p, offerDate: e.target.value }))}
              required
            />
            <Input
              label="Neighbourhood"
              value={form.neighbourhood}
              onChange={(e) => setForm((p) => ({ ...p, neighbourhood: e.target.value }))}
              required
            />
          </div>
          <div className="ds-reg-row">
            <Input
              label="Start time"
              type="time"
              value={form.startTime}
              onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
              required
            />
            <Input
              label="End time"
              type="time"
              value={form.endTime}
              onChange={(e) => setForm((p) => ({ ...p, endTime: e.target.value }))}
              required
            />
          </div>
          <div className="ds-reg-row">
            <Input
              label="Experience"
              value={form.experience}
              onChange={(e) => setForm((p) => ({ ...p, experience: e.target.value }))}
              placeholder="e.g. 4 years"
            />
            <Input
              label="Preferred ages"
              value={form.preferredAges}
              onChange={(e) => setForm((p) => ({ ...p, preferredAges: e.target.value }))}
              placeholder="e.g. 3–9 years"
            />
          </div>
          <Input
            label="Skills"
            value={form.skills}
            onChange={(e) => setForm((p) => ({ ...p, skills: e.target.value }))}
            placeholder="First Aid, Homework help, Crafts..."
          />
          <TextArea
            label="Notes (optional)"
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Share anything helpful for parents..."
          />
        </form>
      </Modal>
    </div>
  );
}
