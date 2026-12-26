import { useCallback, useEffect, useState } from 'react';
import {
  adminDeleteRequest,
  adminResolveReport,
  adminSetUserSuspended,
  adminSetUserVerified,
  fetchAdminOverview,
  fetchAdminUsers,
} from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Input,
  LoadingBlock,
  Modal,
  Select,
  StatusBanner,
} from './ui';

export default function AdminConsole() {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // User search/filter
  const [userQ, setUserQ] = useState('');
  const [userRole, setUserRole] = useState('');
  const [userStatus, setUserStatus] = useState('');

  // Confirmation modal
  const [confirmAction, setConfirmAction] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, usr] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers({ q: userQ.trim(), role: userRole, status: userStatus }),
      ]);
      setOverview(ov);
      setUsers(usr.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load admin console.');
    } finally {
      setLoading(false);
    }
  }, [userQ, userRole, userStatus]);

  useEffect(() => {
    const t = setTimeout(loadAll, 180);
    return () => clearTimeout(t);
  }, [loadAll]);

  async function runConfirmed() {
    if (!confirmAction) return;
    setBusy(true);
    setError('');
    try {
      await confirmAction.onConfirm();
      setNotice(confirmAction.successMessage);
      setConfirmAction(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin action failed.');
    } finally {
      setBusy(false);
    }
  }

  if (loading && !overview) {
    return <LoadingBlock message="Loading administrator console..." />;
  }

  const stats = overview?.stats || {};
  const chart = overview?.activityChart || [];
  const maxChartVal = Math.max(1, ...chart.map((c) => c.value));
  const requests = overview?.requests || [];
  const reports = overview?.reports || [];
  const auditLogs = overview?.auditLogs || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {notice && <StatusBanner tone="success" onDismiss={() => setNotice('')}>{notice}</StatusBanner>}
      {error && <StatusBanner tone="error" onDismiss={() => setError('')}>{error}</StatusBanner>}

      {/* Overview Stats */}
      <div className="ds-grid-stats">
        {[
          { label: 'Total Users', value: stats.totalUsers ?? 0 },
          { label: 'Parents', value: stats.parents ?? 0 },
          { label: 'Caregivers', value: stats.caregivers ?? 0 },
          { label: 'Verified Caregivers', value: stats.verifiedCaregivers ?? 0 },
          { label: 'Total Requests', value: stats.totalRequests ?? 0 },
          { label: 'Pending', value: stats.pendingRequests ?? 0 },
          { label: 'Active Exchanges', value: stats.activeExchanges ?? 0 },
          { label: 'Open Reports', value: stats.openReports ?? 0 },
        ].map((s) => (
          <Card key={s.label}>
            <CardBody>
              <div className="ds-stat">
                <span className="ds-stat__label">{s.label}</span>
                <span className="ds-stat__value" style={{ fontSize: '1.45rem' }}>
                  {s.value}
                </span>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      {/* Activity Chart */}
      <Card>
        <CardHeader>
          <h2 className="ds-section-title">Exchange Activity Breakdown</h2>
          <Button variant="ghost" size="sm" onClick={loadAll}>
            Refresh
          </Button>
        </CardHeader>
        <CardBody>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {chart.map((bar) => (
              <div key={bar.label} style={{ display: 'grid', gridTemplateColumns: '100px 1fr 40px', alignItems: 'center', gap: '0.75rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{bar.label}</span>
                <div style={{ height: '14px', borderRadius: '999px', background: 'var(--bg-subtle)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.round((bar.value / maxChartVal) * 100)}%`,
                      minWidth: bar.value > 0 ? '8px' : '0',
                      background: bar.color,
                      borderRadius: '999px',
                      transition: 'width 240ms ease',
                    }}
                  />
                </div>
                <strong style={{ textAlign: 'right', fontSize: '0.85rem' }}>{bar.value}</strong>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* User Management */}
      <Card>
        <CardHeader>
          <h2 className="ds-section-title">User Management</h2>
          <span className="ds-badge ds-badge--info">{users.length} users</span>
        </CardHeader>
        <CardBody>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
            <Input
              label="Search users"
              value={userQ}
              onChange={(e) => setUserQ(e.target.value)}
              placeholder="Name, email, area..."
            />
            <Select
              label="Role"
              value={userRole}
              onChange={(e) => setUserRole(e.target.value)}
              options={[
                { value: '', label: 'All roles' },
                { value: 'parent', label: 'Parents' },
                { value: 'caregiver', label: 'Caregivers' },
                { value: 'admin', label: 'Admins' },
              ]}
            />
            <Select
              label="Status"
              value={userStatus}
              onChange={(e) => setUserStatus(e.target.value)}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'suspended', label: 'Suspended' },
              ]}
            />
          </div>

          <ul className="ds-list">
            {users.map((u) => (
              <li className="ds-list__item" key={u.id}>
                <div>
                  <strong>{u.fullName}</strong>{' '}
                  <span className={`ds-badge ds-badge--${u.role === 'admin' ? 'warning' : u.role === 'caregiver' ? 'success' : 'info'}`}>
                    {u.role}
                  </span>{' '}
                  {u.verified && <span className="ds-badge ds-badge--success">✓ Verified</span>}
                  {u.suspended && <span className="ds-badge ds-badge--danger">Suspended</span>}
                  <span className="ds-list__meta">
                    {u.email} · 📍 {u.neighbourhood}
                  </span>
                </div>
                {u.role !== 'admin' && (
                  <div className="ds-row">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setConfirmAction({
                          title: u.verified ? 'Remove verification?' : 'Verify account?',
                          description: `${u.verified ? 'Remove' : 'Grant'} verification badge for ${u.fullName}.`,
                          successMessage: `Verification updated for ${u.fullName}.`,
                          onConfirm: () => adminSetUserVerified(u.id, !u.verified),
                        })
                      }
                    >
                      {u.verified ? 'Unverify' : 'Verify'}
                    </Button>
                    <Button
                      variant={u.suspended ? 'primary' : 'danger'}
                      size="sm"
                      onClick={() =>
                        setConfirmAction({
                          title: u.suspended ? 'Restore account?' : 'Suspend account?',
                          description: u.suspended
                            ? `Allow ${u.fullName} to sign in again.`
                            : `Suspend ${u.fullName} and revoke their active sessions.`,
                          successMessage: `Account ${u.suspended ? 'restored' : 'suspended'} for ${u.fullName}.`,
                          onConfirm: () => adminSetUserSuspended(u.id, !u.suspended),
                        })
                      }
                    >
                      {u.suspended ? 'Restore' : 'Suspend'}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      {/* Listings & Reports */}
      <div className="ds-grid-2">
        <Card>
          <CardHeader>
            <h2 className="ds-section-title">Reports Queue</h2>
            <span className={`ds-badge ${stats.openReports > 0 ? 'ds-badge--danger' : 'ds-badge--success'}`}>
              {stats.openReports ?? 0} open
            </span>
          </CardHeader>
          <CardBody>
            {reports.length === 0 ? (
              <EmptyState icon="🛡️" title="No reports submitted" description="Suspicious profiles or listings reported by users will appear here." />
            ) : (
              <ul className="ds-list">
                {reports.map((rp) => (
                  <li className="ds-list__item" key={rp.id}>
                    <div>
                      <strong>
                        {rp.target_type} #{rp.target_id}
                      </strong>
                      <span className="ds-subtitle" style={{ display: 'block' }}>{rp.reason}</span>
                      <span className="ds-list__meta">Reported by {rp.reporter_name} · {rp.status}</span>
                    </div>
                    {rp.status === 'open' && (
                      <div className="ds-row">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            setConfirmAction({
                              title: 'Resolve report?',
                              description: `Mark report #${rp.id} as resolved.`,
                              successMessage: `Report #${rp.id} resolved.`,
                              onConfirm: () => adminResolveReport(rp.id, 'resolved', 'Reviewed by administrator'),
                            })
                          }
                        >
                          Resolve
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setConfirmAction({
                              title: 'Dismiss report?',
                              description: `Mark report #${rp.id} as dismissed.`,
                              successMessage: `Report #${rp.id} dismissed.`,
                              onConfirm: () => adminResolveReport(rp.id, 'dismissed', 'No violation found'),
                            })
                          }
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="ds-section-title">Moderation: Request Listings</h2>
          </CardHeader>
          <CardBody>
            {requests.length === 0 ? (
              <EmptyState icon="📋" title="No requests yet" description="Childcare listings will appear here for moderation." />
            ) : (
              <ul className="ds-list">
                {requests.map((r) => (
                  <li className="ds-list__item" key={r.id}>
                    <div>
                      <strong>{r.title}</strong>
                      <span className="ds-list__meta">
                        {r.parent_name} · {r.neighbourhood} · {r.status}
                      </span>
                    </div>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() =>
                        setConfirmAction({
                          title: 'Remove unsafe listing?',
                          description: `Permanently delete "${r.title}" from the platform.`,
                          successMessage: `Removed listing "${r.title}".`,
                          onConfirm: () => adminDeleteRequest(r.id),
                        })
                      }
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Audit Log */}
      <Card>
        <CardHeader>
          <h2 className="ds-section-title">Administrator Action Log</h2>
        </CardHeader>
        <CardBody>
          {auditLogs.length === 0 ? (
            <EmptyState icon="🧾" title="No admin actions yet" description="Every verification, suspension, listing removal, and report decision is recorded here." />
          ) : (
            <ul className="ds-list">
              {auditLogs.map((log) => (
                <li className="ds-list__item" key={log.id}>
                  <div>
                    <strong>{log.action}</strong> — {log.details}
                    <span className="ds-list__meta">
                      By {log.admin_name} · {log.created_at}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(confirmAction)}
        onClose={() => !busy && setConfirmAction(null)}
        title={confirmAction?.title || 'Confirm action'}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy} onClick={runConfirmed}>
              Confirm
            </Button>
          </>
        }
      >
        <p>{confirmAction?.description}</p>
      </Modal>
    </div>
  );
}
