import { useMemo, useState } from 'react';
import { registerUser } from '../api.js';
import { Button, Input, Modal, Select, StatusBanner } from './ui';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  neighbourhood: '',
  role: 'parent',
  photo: '',
};

function getPasswordStrength(password) {
  if (!password) {
    return { score: 0, label: 'Enter a password', tone: 'none', tips: [] };
  }

  let score = 0;
  const tips = [];

  if (password.length >= 8) {
    score += 1;
  } else {
    tips.push('8+ characters');
  }

  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) {
    score += 1;
  } else {
    tips.push('upper & lowercase');
  }

  if (/\d/.test(password)) {
    score += 1;
  } else {
    tips.push('a number');
  }

  if (/[^A-Za-z0-9]/.test(password)) {
    score += 1;
  } else {
    tips.push('a symbol');
  }

  const levels = [
    { label: 'Weak', tone: 'weak' },
    { label: 'Weak', tone: 'weak' },
    { label: 'Fair', tone: 'fair' },
    { label: 'Good', tone: 'good' },
    { label: 'Strong', tone: 'strong' },
  ];

  return { score, ...levels[score], tips };
}

function validateClient(form) {
  const errors = {};

  if (form.fullName.trim().length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  }
  if (!form.email.trim() || !EMAIL_RE.test(form.email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }
  const digits = form.phone.replace(/\D/g, '');
  if (!form.phone.trim() || digits.length < 7 || digits.length > 15) {
    errors.phone = 'Please enter a valid phone number (7–15 digits).';
  }
  if (form.password.length < 8) {
    errors.password = 'Password must be at least 8 characters long.';
  }
  if (form.neighbourhood.trim().length < 2) {
    errors.neighbourhood = 'Please enter your neighbourhood.';
  }
  if (!['parent', 'caregiver'].includes(form.role)) {
    errors.role = 'Please select Parent or Caregiver.';
  }

  return errors;
}

export default function RegistrationModal({
  open,
  onClose,
  onSuccess,
  opportunityTitle,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(
    () => getPasswordStrength(form.password),
    [form.password]
  );

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (formError) {
      setFormError('');
    }
  }

  function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        photo: 'Please upload a PNG, JPEG, or WebP image.',
      }));
      event.target.value = '';
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setFieldErrors((prev) => ({
        ...prev,
        photo: 'Photo is too large. Please keep it under 2 MB.',
      }));
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      updateField('photo', typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  }

  function resetAndClose() {
    if (submitting) return;
    setForm(INITIAL_FORM);
    setFieldErrors({});
    setFormError('');
    onClose?.();
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const errors = validateClient(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted fields and try again.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    setFieldErrors({});

    try {
      const response = await registerUser({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        neighbourhood: form.neighbourhood.trim(),
        role: form.role,
        photo: form.photo,
      });

      setForm(INITIAL_FORM);
      onSuccess?.(response.user);
      onClose?.();
    } catch (err) {
      const serverFields = err?.fields || {};
      if (Object.keys(serverFields).length > 0) {
        setFieldErrors(serverFields);
      }
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not create your account. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={
        opportunityTitle
          ? `Sign up to join: ${opportunityTitle}`
          : 'Create your CareConnect account'
      }
      footer={
        <>
          <Button variant="secondary" disabled={submitting} onClick={resetAndClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="registration-form"
            loading={submitting}
          >
            Create Account
          </Button>
        </>
      }
    >
      <form
        id="registration-form"
        className="ds-reg-form"
        onSubmit={handleSubmit}
        noValidate
      >
        {formError && <StatusBanner tone="error">{formError}</StatusBanner>}

        <Input
          label="Full name"
          name="fullName"
          value={form.fullName}
          onChange={(e) => updateField('fullName', e.target.value)}
          placeholder="e.g. Ananya Sharma"
          error={fieldErrors.fullName}
          required
          autoComplete="name"
        />

        <div className="ds-reg-row">
          <Input
            label="Email address"
            type="email"
            name="email"
            value={form.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="you@example.com"
            error={fieldErrors.email}
            required
            autoComplete="email"
          />
          <Input
            label="Phone number"
            type="tel"
            name="phone"
            value={form.phone}
            onChange={(e) => updateField('phone', e.target.value)}
            placeholder="+91 98765 43210"
            error={fieldErrors.phone}
            required
            autoComplete="tel"
          />
        </div>

        <div className="ds-reg-password">
          <Input
            label="Password"
            type="password"
            name="password"
            value={form.password}
            onChange={(e) => updateField('password', e.target.value)}
            placeholder="Create a strong password"
            error={fieldErrors.password}
            required
            autoComplete="new-password"
          />
          <div className="ds-strength" aria-live="polite">
            <div className="ds-strength__track">
              <div
                className={`ds-strength__bar ds-strength__bar--${strength.tone}`}
                style={{ width: `${(strength.score / 4) * 100}%` }}
              />
            </div>
            <div className="ds-strength__meta">
              <span className={`ds-strength__label ds-strength__label--${strength.tone}`}>
                {strength.label}
              </span>
              {form.password && strength.tips.length > 0 && (
                <span className="ds-field__hint">
                  Add: {strength.tips.join(', ')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="ds-reg-row">
          <Input
            label="Neighbourhood"
            name="neighbourhood"
            value={form.neighbourhood}
            onChange={(e) => updateField('neighbourhood', e.target.value)}
            placeholder="e.g. Greenview Park"
            error={fieldErrors.neighbourhood}
            required
          />
          <Select
            label="Role"
            name="role"
            value={form.role}
            onChange={(e) => updateField('role', e.target.value)}
            error={fieldErrors.role}
            required
            options={[
              { value: 'parent', label: 'Parent' },
              { value: 'caregiver', label: 'Caregiver' },
            ]}
          />
        </div>

        <div className="ds-field">
          <label className="ds-field__label" htmlFor="reg-photo">
            Profile photo (optional)
          </label>
          <div className="ds-photo-picker">
            {form.photo ? (
              <img
                src={form.photo}
                alt="Selected profile preview"
                className="ds-photo-preview"
              />
            ) : (
              <div className="ds-photo-placeholder" aria-hidden="true">
                👤
              </div>
            )}
            <div className="ds-photo-controls">
              <input
                id="reg-photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoChange}
              />
              <span className="ds-field__hint">PNG, JPEG, or WebP up to 2 MB.</span>
              {form.photo && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => updateField('photo', '')}
                >
                  Remove photo
                </Button>
              )}
            </div>
          </div>
          {fieldErrors.photo && (
            <span className="ds-field__error" role="alert">
              {fieldErrors.photo}
            </span>
          )}
        </div>
      </form>
    </Modal>
  );
}
