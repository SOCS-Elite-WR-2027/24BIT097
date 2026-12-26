import { useCallback, useEffect, useState } from 'react';
import {
  fetchPrivacySettings,
  submitReport,
  unblockUser,
  updatePrivacySettings,
} from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Input,
  LoadingBlock,
  Select,
  StatusBanner,
  TextArea,
} from './ui';

export default function SafetyPrivacyView() {
  const [shareContact, setShareContact] = useState(false);
  const [consentAt, setConsentAt] = useState(null);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Report form
  const [targetType, setTargetType] = useState('user');
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPrivacySettings();
      setShareContact(Boolean(res.privacyShareContact));
      setConsentAt(res.consentContactAt);
      setBlockedUsers(res.blockedUsers || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load privacy settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleConsentToggle() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await updatePrivacySettings(!shareContact);
      setShareContact(Boolean(res.privacyShareContact));
      setNotice(res.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update consent.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUnblock(id) {
    await unblockUser(id);
    setNotice('User unblocked.');
    await load();
  }

  async function handleReport(event) {
    event.preventDefault();
    setReporting(true);
    setError('');
    setNotice('');
    try {
      const res = await submitReport({
        targetType,
        targetId: Number(targetId),
        reason,
      });
      setTargetId('');
      setReason('');
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setReporting(false);
    }
  }

  if (loading) return <LoadingBlock message="Loading safety & privacy settings..." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <StatusBanner tone="info">
        <strong>Child Privacy Reminder:</strong> Children&apos;s full names, photos,
        medical details, and exact home addresses are <strong>never</strong> displayed publicly
        on CareConnect. Only general neighbourhood areas and age ranges are shared.
      </StatusBanner>

      {notice && <StatusBanner tone="success" onDismiss={() => setNotice('')}>{notice}</StatusBanner>}
      {error && <StatusBanner tone="error" onDismiss={() => setError('')}>{error}</StatusBanner>}

      <div className="ds-grid-2">
        {/* Safety Guidelines */}
        <Card>
          <CardHeader>
            <h2 className="ds-section-title">Safety Guidelines</h2>
            <span className="ds-badge ds-badge--success">Community Standard</span>
          </CardHeader>
          <CardBody>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.5rem', fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
              <li>Look for the <strong>✓ Verified</strong> badge on caregiver and parent profiles.</li>
              <li>Meet in a public neighbourhood location before your first exchange.</li>
              <li>Keep all initial coordination inside CareConnect private messaging.</li>
              <li>Never share children&apos;s personal IDs, exact street addresses, or passwords.</li>
              <li>Report any suspicious profile, message, or listing right away.</li>
            </ul>
          </CardBody>
        </Card>

        {/* Privacy & Contact Consent */}
        <Card>
          <CardHeader>
            <h2 className="ds-section-title">Privacy &amp; Contact Consent</h2>
          </CardHeader>
          <CardBody>
            <p className="ds-subtitle">
              Your email and phone number are always hidden from the public directory.
              Toggle below to explicitly consent before sharing contact details with an
              accepted exchange partner.
            </p>
            <div className="ds-row" style={{ justifyContent: 'space-between' }}>
              <span className={`ds-badge ${shareContact ? 'ds-badge--success' : 'ds-badge--warning'}`}>
                {shareContact ? 'Consent granted' : 'Contact details hidden'}
              </span>
              <Button
                variant={shareContact ? 'secondary' : 'primary'}
                size="sm"
                loading={saving}
                onClick={handleConsentToggle}
              >
                {shareContact ? 'Withdraw Consent' : 'Give Consent'}
              </Button>
            </div>
            {consentAt && (
              <span className="ds-field__hint">Consent recorded: {consentAt}</span>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="ds-grid-2">
        {/* Submit Report */}
        <Card>
          <CardHeader>
            <h2 className="ds-section-title">Report a Safety Concern</h2>
          </CardHeader>
          <CardBody>
            <form className="ds-reg-form" onSubmit={handleReport}>
              <div className="ds-reg-row">
                <Select
                  label="What are you reporting?"
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value)}
                  options={[
                    { value: 'user', label: 'User profile' },
                    { value: 'request', label: 'Childcare request' },
                    { value: 'offer', label: 'Caregiver offer' },
                  ]}
                />
                <Input
                  label="ID number"
                  type="number"
                  min="1"
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="e.g. 1"
                  required
                />
              </div>
              <TextArea
                label="Describe the concern"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Share details so an administrator can review promptly..."
                required
              />
              <div>
                <Button type="submit" variant="danger" loading={reporting}>
                  Submit Report
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Blocked Users */}
        <Card>
          <CardHeader>
            <h2 className="ds-section-title">Blocked Users</h2>
          </CardHeader>
          <CardBody>
            {blockedUsers.length === 0 ? (
              <EmptyState
                icon="🛡️"
                title="No blocked users"
                description="Users you block cannot send you private messages."
              />
            ) : (
              <ul className="ds-list">
                {blockedUsers.map((b) => (
                  <li className="ds-list__item" key={b.id}>
                    <div>
                      <strong>{b.full_name}</strong>
                      <span className="ds-list__meta">
                        {b.role} · 📍 {b.neighbourhood}
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleUnblock(b.blocked_id)}
                    >
                      Unblock
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
