import { useEffect, useState } from 'react';
import { createCareRequest, updateCareRequest } from '../api.js';
import { Button, Input, Modal, Select, StatusBanner, TextArea } from './ui';

const HELP_TYPES = [
  { value: 'Babysitting', label: 'Babysitting' },
  { value: 'Homework Help', label: 'Homework Help' },
  { value: 'School Pickup', label: 'School Pickup / Drop-off' },
  { value: 'Meal Prep', label: 'Meal Prep & Feeding' },
  { value: 'Playtime & Activities', label: 'Playtime & Activities' },
  { value: 'Overnight Care', label: 'Overnight Care' },
];

function buildInitial(existing, defaultNeighbourhood) {
  if (existing) {
    return {
      title: existing.title || '',
      description: existing.description || '',
      requestDate: existing.request_date || '',
      startTime: existing.start_time || '',
      endTime: existing.end_time || '',
      numChildren: String(existing.num_children || 1),
      childAge: existing.child_age || '',
      neighbourhood: existing.neighbourhood || defaultNeighbourhood || '',
      helpType: existing.help_type || 'Babysitting',
      notes: existing.notes || '',
    };
  }
  return {
    title: '',
    description: '',
    requestDate: '',
    startTime: '16:00',
    endTime: '18:00',
    numChildren: '1',
    childAge: '',
    neighbourhood: defaultNeighbourhood || '',
    helpType: 'Babysitting',
    notes: '',
  };
}

function validateStep(form) {
  const errors = {};
  if (form.title.trim().length < 3) {
    errors.title = 'Please enter a title (at least 3 characters).';
  }
  if (!form.requestDate) {
    errors.requestDate = 'Please pick a date.';
  }
  if (!form.startTime) {
    errors.startTime = 'Please pick a start time.';
  }
  if (!form.endTime) {
    errors.endTime = 'Please pick an end time.';
  }
  if (form.startTime && form.endTime) {
    const [sh, sm] = form.startTime.split(':').map(Number);
    const [eh, em] = form.endTime.split(':').map(Number);
    if (eh * 60 + em - (sh * 60 + sm) <= 0) {
      errors.endTime = 'End time must be after start time.';
    }
  }
  const count = Number(form.numChildren);
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    errors.numChildren = 'Must be between 1 and 10.';
  }
  if (!form.childAge.trim()) {
    errors.childAge = 'Please enter the age range.';
  }
  if (!form.neighbourhood.trim()) {
    errors.neighbourhood = 'Please enter your neighbourhood.';
  }
  return errors;
}

export default function CareRequestModal({
  open,
  onClose,
  onSaved,
  existingRequest = null,
  defaultNeighbourhood = '',
}) {
  const isEditing = Boolean(existingRequest);
  const [step, setStep] = useState('form'); // 'form' | 'confirm'
  const [form, setForm] = useState(() =>
    buildInitial(existingRequest, defaultNeighbourhood)
  );
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep('form');
    setForm(buildInitial(existingRequest, defaultNeighbourhood));
    setFieldErrors({});
    setFormError('');
  }, [open, existingRequest, defaultNeighbourhood]);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (formError) setFormError('');
  }

  function handleReview(event) {
    event.preventDefault();
    const errors = validateStep(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted fields before continuing.');
      return;
    }
    setFormError('');
    setStep('confirm');
  }

  async function handleConfirm() {
    setSubmitting(true);
    setFormError('');
    try {
      const payload = {
        ...form,
        numChildren: Number(form.numChildren),
      };
      if (isEditing) {
        await updateCareRequest(existingRequest.id, payload);
      } else {
        await createCareRequest(payload);
      }
      onSaved?.(isEditing ? 'updated' : 'created');
      onClose?.();
    } catch (err) {
      setFieldErrors(err?.fields || {});
      setFormError(
        err instanceof Error ? err.message : 'Could not save request.'
      );
      setStep('form');
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    step === 'confirm'
      ? isEditing
        ? 'Confirm changes'
        : 'Confirm your childcare request'
      : isEditing
      ? 'Edit childcare request'
      : 'Create a childcare request';

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={title}
      footer={
        step === 'form' ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="care-request-form">
              Review &amp; Confirm →
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() => setStep('form')}
            >
              ← Back to Edit
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              onClick={handleConfirm}
            >
              {isEditing ? 'Save Changes' : 'Confirm & Post Request'}
            </Button>
          </>
        )
      }
    >
      {formError && <StatusBanner tone="error">{formError}</StatusBanner>}

      {step === 'form' ? (
        <form
          id="care-request-form"
          className="ds-reg-form"
          onSubmit={handleReview}
          noValidate
        >
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => updateField('title', e.target.value)}
            placeholder="e.g. Evening homework & dinner help"
            error={fieldErrors.title}
            required
          />

          <TextArea
            label="Description"
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
            placeholder="Describe what help you need and what the session looks like..."
          />

          <div className="ds-reg-row">
            <Input
              label="Date"
              type="date"
              value={form.requestDate}
              onChange={(e) => updateField('requestDate', e.target.value)}
              error={fieldErrors.requestDate}
              required
            />
            <Select
              label="Type of help needed"
              value={form.helpType}
              onChange={(e) => updateField('helpType', e.target.value)}
              options={HELP_TYPES}
            />
          </div>

          <div className="ds-reg-row">
            <Input
              label="Start time"
              type="time"
              value={form.startTime}
              onChange={(e) => updateField('startTime', e.target.value)}
              error={fieldErrors.startTime}
              required
            />
            <Input
              label="End time"
              type="time"
              value={form.endTime}
              onChange={(e) => updateField('endTime', e.target.value)}
              error={fieldErrors.endTime}
              required
            />
          </div>

          <div className="ds-reg-row">
            <Input
              label="Number of children"
              type="number"
              min="1"
              max="10"
              value={form.numChildren}
              onChange={(e) => updateField('numChildren', e.target.value)}
              error={fieldErrors.numChildren}
              required
            />
            <Input
              label="Age range"
              value={form.childAge}
              onChange={(e) => updateField('childAge', e.target.value)}
              placeholder="e.g. 4–7 years"
              error={fieldErrors.childAge}
              required
            />
          </div>

          <Input
            label="Neighbourhood"
            value={form.neighbourhood}
            onChange={(e) => updateField('neighbourhood', e.target.value)}
            error={fieldErrors.neighbourhood}
            required
          />

          <TextArea
            label="Special notes (optional)"
            value={form.notes}
            onChange={(e) => updateField('notes', e.target.value)}
            placeholder="Allergies, bedtime routines, pets, or preferences..."
          />
        </form>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <StatusBanner tone="info">
            Please review these details carefully before{' '}
            {isEditing ? 'saving your changes' : 'posting your request'}.
          </StatusBanner>
          <div
            style={{
              display: 'grid',
              gap: '0.5rem',
              fontSize: '0.92rem',
              padding: '0.9rem',
              borderRadius: '10px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div><strong>Title:</strong> {form.title}</div>
            {form.description && (
              <div><strong>Description:</strong> {form.description}</div>
            )}
            <div><strong>Date:</strong> {form.requestDate}</div>
            <div>
              <strong>Time:</strong> {form.startTime} – {form.endTime}
            </div>
            <div>
              <strong>Children:</strong> {form.numChildren} ({form.childAge})
            </div>
            <div><strong>Type of help:</strong> {form.helpType}</div>
            <div><strong>Neighbourhood:</strong> {form.neighbourhood}</div>
            {form.notes && (
              <div><strong>Special notes:</strong> {form.notes}</div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
