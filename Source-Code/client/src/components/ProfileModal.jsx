import { useEffect, useState } from 'react';
import { fetchProfile, updateProfile } from '../api.js';
import { Button, Input, LoadingBlock, Modal, StatusBanner, TextArea } from './ui';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

function toFormState(user) {
  return {
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    neighbourhood: user?.neighbourhood || '',
    photo: user?.photo || '',
    bio: user?.bio || '',
    experience: user?.experience || '',
    skills: user?.skills || '',
    availability: user?.availability || '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  };
}

export default function ProfileModal({ open, onClose, user, onUpdated }) {
  const [form, setForm] = useState(() => toFormState(user));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    setFieldErrors({});
    fetchProfile()
      .then((res) => {
        if (active && res?.user) {
          setForm(toFormState(res.user));
        }
      })
      .catch(() => {
        if (active) {
          setForm(toFormState(user));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, user]);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (error) setError('');
  }

  function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        photo: 'Photo must be a PNG, JPEG, or WebP image.',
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

  function handleCancel() {
    if (saving) return;
    setForm(toFormState(user));
    setFieldErrors({});
    setError('');
    onClose?.();
  }

  async function handleSave(event) {
    event.preventDefault();

    if (form.newPassword || form.confirmPassword) {
      if (form.newPassword !== form.confirmPassword) {
        setFieldErrors((prev) => ({
          ...prev,
          confirmPassword: 'Passwords do not match.',
        }));
        setError('Please fix the highlighted fields and try again.');
        return;
      }
    }

    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      const res = await updateProfile({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        neighbourhood: form.neighbourhood,
        photo: form.photo,
        bio: form.bio,
        experience: form.experience,
        skills: form.skills,
        availability: form.availability,
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      onUpdated?.(res.user, res.passwordChanged);
      onClose?.();
    } catch (err) {
      setFieldErrors(err?.fields || {});
      setError(
        err instanceof Error ? err.message : 'Could not update your profile.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleCancel}
      title="Your Profile"
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={handleCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="profile-edit-form"
            loading={saving}
            disabled={loading}
          >
            Save Changes
          </Button>
        </>
      }
    >
      {loading ? (
        <LoadingBlock message="Loading your profile..." />
      ) : (
        <form
          id="profile-edit-form"
          className="ds-reg-form"
          onSubmit={handleSave}
          noValidate
        >
          {error && <StatusBanner tone="error">{error}</StatusBanner>}

          {/* Photo */}
          <div className="ds-field">
            <label className="ds-field__label" htmlFor="profile-photo">
              Profile photo
            </label>
            <div className="ds-photo-picker">
              {form.photo ? (
                <img
                  src={form.photo}
                  alt={form.fullName || 'Profile'}
                  className="ds-photo-preview"
                />
              ) : (
                <div className="ds-photo-placeholder" aria-hidden="true">
                  👤
                </div>
              )}
              <div className="ds-photo-controls">
                <input
                  id="profile-photo"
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

          <Input
            label="Full name"
            value={form.fullName}
            onChange={(e) => updateField('fullName', e.target.value)}
            error={fieldErrors.fullName}
            required
          />

          <div className="ds-reg-row">
            <Input
              label="Email address"
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              error={fieldErrors.email}
              required
            />
            <Input
              label="Phone number"
              type="tel"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              error={fieldErrors.phone}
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
            label="Short bio"
            value={form.bio}
            onChange={(e) => updateField('bio', e.target.value)}
            placeholder="Tell families and caregivers a little about yourself..."
          />

          <div className="ds-reg-row">
            <Input
              label="Childcare experience"
              value={form.experience}
              onChange={(e) => updateField('experience', e.target.value)}
              placeholder="e.g. 3 years with ages 4–10"
            />
            <Input
              label="Availability"
              value={form.availability}
              onChange={(e) => updateField('availability', e.target.value)}
              placeholder="e.g. Weekends & evenings"
            />
          </div>

          <Input
            label="Skills"
            value={form.skills}
            onChange={(e) => updateField('skills', e.target.value)}
            placeholder="e.g. Homework help, First Aid, Reading, Meal prep"
          />

          <hr
            style={{
              width: '100%',
              border: 0,
              borderTop: '1px solid var(--border-default)',
              margin: '0.25rem 0',
            }}
          />

          <p className="ds-subtitle" style={{ fontWeight: 600 }}>
            Change password (optional)
          </p>

          <Input
            label="Current password"
            type="password"
            value={form.currentPassword}
            onChange={(e) => updateField('currentPassword', e.target.value)}
            error={fieldErrors.currentPassword}
            autoComplete="current-password"
          />

          <div className="ds-reg-row">
            <Input
              label="New password"
              type="password"
              value={form.newPassword}
              onChange={(e) => updateField('newPassword', e.target.value)}
              placeholder="At least 8 characters"
              error={fieldErrors.newPassword}
              autoComplete="new-password"
            />
            <Input
              label="Confirm new password"
              type="password"
              value={form.confirmPassword}
              onChange={(e) => updateField('confirmPassword', e.target.value)}
              error={fieldErrors.confirmPassword}
              autoComplete="new-password"
            />
          </div>
        </form>
      )}
    </Modal>
  );
}
