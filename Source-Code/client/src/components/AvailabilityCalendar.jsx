import { useCallback, useEffect, useState } from 'react';
import {
  addAvailabilitySlot,
  deleteAvailability,
  fetchCalendarAvailability,
} from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Input,
  LoadingBlock,
  StatusBanner,
} from './ui';

export default function AvailabilityCalendar({ user }) {
  const isCaregiver = user.role === 'caregiver';
  const [viewMode, setViewMode] = useState('weekly'); // 'weekly' | 'monthly'
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [dayDate, setDayDate] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('14:00');
  const [neighbourhood, setNeighbourhood] = useState(user.neighbourhood || '');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCalendarAvailability();
      setSlots(res.slots || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load calendar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdd(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await addAvailabilitySlot({
        dayDate,
        startTime,
        endTime,
        neighbourhood,
        notes,
      });
      setDayDate('');
      setNotes('');
      setNotice('Availability slot added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add slot.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id) {
    setError('');
    try {
      await deleteAvailability(id);
      setNotice('Availability slot removed.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove slot.');
    }
  }

  // Group slots by date for clear weekly/monthly overview
  const grouped = slots.reduce((acc, slot) => {
    const key = slot.day_date || 'Unscheduled';
    if (!acc[key]) acc[key] = [];
    acc[key].push(slot);
    return acc;
  }, {});
  const dates = Object.keys(grouped).sort();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <Card>
        <CardBody>
          <div className="ds-header">
            <div>
              <h2 className="ds-section-title" style={{ fontSize: '1.25rem' }}>
                Availability Calendar
              </h2>
              <p className="ds-subtitle">
                {isCaregiver
                  ? 'Add dates and time slots. Overlapping times on the same day are blocked automatically.'
                  : 'Check when verified and local caregivers are available to help.'}
              </p>
            </div>
            <div className="ds-row">
              <Button
                variant={viewMode === 'weekly' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setViewMode('weekly')}
              >
                Weekly View
              </Button>
              <Button
                variant={viewMode === 'monthly' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setViewMode('monthly')}
              >
                Monthly View
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {notice && <StatusBanner tone="success" onDismiss={() => setNotice('')}>{notice}</StatusBanner>}
      {error && <StatusBanner tone="error" onDismiss={() => setError('')}>{error}</StatusBanner>}

      {isCaregiver && (
        <Card>
          <CardHeader>
            <h3 className="ds-section-title">Add Available Slot</h3>
          </CardHeader>
          <CardBody>
            <form
              onSubmit={handleAdd}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '0.75rem',
                alignItems: 'end',
              }}
            >
              <Input label="Date" type="date" value={dayDate} onChange={(e) => setDayDate(e.target.value)} required />
              <Input label="Start time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
              <Input label="End time" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
              <Input label="Neighbourhood" value={neighbourhood} onChange={(e) => setNeighbourhood(e.target.value)} required />
              <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
              <Button type="submit" variant="primary" loading={saving}>
                Add Slot
              </Button>
            </form>
          </CardBody>
        </Card>
      )}

      {loading ? (
        <LoadingBlock message="Loading calendar..." />
      ) : dates.length === 0 ? (
        <EmptyState
          icon="📅"
          title="No availability slots scheduled"
          description={
            isCaregiver
              ? 'Add your first time slot above so parents can plan around your schedule.'
              : 'Caregivers have not published open calendar slots yet.'
          }
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              viewMode === 'weekly'
                ? 'repeat(auto-fill, minmax(260px, 1fr))'
                : 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: '1rem',
          }}
        >
          {dates.map((d) => (
            <Card key={d}>
              <CardHeader>
                <strong>📅 {d}</strong>
                <span className="ds-badge ds-badge--info">
                  {grouped[d].length} slot{grouped[d].length === 1 ? '' : 's'}
                </span>
              </CardHeader>
              <CardBody>
                <ul className="ds-list">
                  {grouped[d].map((slot) => (
                    <li className="ds-list__item" key={slot.id}>
                      <div>
                        <strong>{slot.time_slot}</strong>
                        <span className="ds-list__meta">
                          {slot.caregiver_name ? `${slot.caregiver_name} · ` : ''}
                          📍 {slot.neighbourhood}
                          {slot.notes ? ` · ${slot.notes}` : ''}
                        </span>
                      </div>
                      {isCaregiver && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleRemove(slot.id)}
                        >
                          Remove
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
