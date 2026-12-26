import { useCallback, useEffect, useState } from 'react';
import {
  acceptConnection,
  deleteConnection,
  fetchDirectory,
  rejectConnection,
  sendConnectionRequest,
} from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  Select,
  StatusBanner,
} from './ui';

export default function CommunityDirectory({
  compact = false,
  signedIn = false,
}) {
  const [members, setMembers] = useState([]);
  const [neighbourhoods, setNeighbourhoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyMemberId, setBusyMemberId] = useState(null);

  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [neighbourhood, setNeighbourhood] = useState('');
  const [verified, setVerified] = useState('');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchDirectory({
        q: search.trim(),
        role,
        neighbourhood,
        verified,
      });
      setMembers(res.members || []);
      setNeighbourhoods(res.neighbourhoods || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load community directory.'
      );
    } finally {
      setLoading(false);
    }
  }, [search, role, neighbourhood, verified]);

  useEffect(() => {
    const timer = setTimeout(loadDirectory, 180);
    return () => clearTimeout(timer);
  }, [loadDirectory]);

  const hasFilters = Boolean(search || role || neighbourhood || verified);

  function clearFilters() {
    setSearch('');
    setRole('');
    setNeighbourhood('');
    setVerified('');
  }

  async function runConnectionAction(memberId, actionFn, successMessage) {
    setBusyMemberId(memberId);
    setError('');
    setNotice('');
    try {
      await actionFn();
      setNotice(successMessage);
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection action failed.');
    } finally {
      setBusyMemberId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Filters Bar */}
      <Card>
        <CardBody>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '0.75rem',
              alignItems: 'end',
            }}
          >
            <Input
              label="Search members"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, skill, bio, or area..."
            />
            <Select
              label="Role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              options={[
                { value: '', label: 'All roles' },
                { value: 'parent', label: 'Parents' },
                { value: 'caregiver', label: 'Caregivers' },
              ]}
            />
            <Select
              label="Neighbourhood"
              value={neighbourhood}
              onChange={(e) => setNeighbourhood(e.target.value)}
              options={[
                { value: '', label: 'All neighbourhoods' },
                ...neighbourhoods.map((area) => ({ value: area, label: area })),
              ]}
            />
            <Select
              label="Verification"
              value={verified}
              onChange={(e) => setVerified(e.target.value)}
              options={[
                { value: '', label: 'Any status' },
                { value: 'true', label: 'Verified only' },
                { value: 'false', label: 'Pending review' },
              ]}
            />
          </div>
          <div
            className="ds-row"
            style={{ justifyContent: 'space-between', marginTop: '0.25rem' }}
          >
            <span className="ds-field__hint">
              Showing {members.length}{' '}
              {members.length === 1 ? 'member' : 'members'} · Private contact
              details (email &amp; phone) are kept hidden.
            </span>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      {/* States */}
      {notice && (
        <StatusBanner tone="success" onDismiss={() => setNotice('')}>
          {notice}
        </StatusBanner>
      )}
      {loading && <LoadingBlock message="Loading community profiles..." />}

      {!loading && error && (
        <ErrorState
          title="Could not load directory"
          description={error}
          action={
            <Button variant="danger" onClick={loadDirectory}>
              Retry
            </Button>
          }
        />
      )}

      {!loading && !error && members.length === 0 && (
        <EmptyState
          icon="👥"
          title={
            hasFilters
              ? 'No matching members found'
              : 'No community members yet'
          }
          description={
            hasFilters
              ? 'Try clearing or adjusting your search and filter options.'
              : 'Registered parents and caregivers will appear here once they join CareConnect.'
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

      {/* Profile Cards Grid */}
      {!loading && !error && members.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: compact
              ? 'repeat(auto-fill, minmax(260px, 1fr))'
              : 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: '1rem',
          }}
        >
          {members.map((member) => (
            <Card key={member.id} interactive>
              <CardBody>
                <div className="ds-row" style={{ gap: '0.75rem', flexWrap: 'nowrap' }}>
                  {member.photo ? (
                    <img
                      src={member.photo}
                      alt={member.fullName}
                      className="ds-photo-preview"
                    />
                  ) : (
                    <div className="ds-photo-placeholder" aria-hidden="true">
                      {member.role === 'caregiver' ? '🤝' : '👪'}
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <h3
                      style={{
                        fontSize: '1.02rem',
                        fontWeight: 600,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {member.fullName}
                    </h3>
                    <span className="ds-list__meta">
                      📍 {member.neighbourhood}
                    </span>
                  </div>
                </div>

                <div className="ds-row">
                  <span
                    className={`ds-badge ${
                      member.role === 'caregiver'
                        ? 'ds-badge--success'
                        : 'ds-badge--info'
                    }`}
                  >
                    {member.role === 'caregiver' ? 'Caregiver' : 'Parent'}
                  </span>
                  <span
                    className={`ds-badge ${
                      member.verified
                        ? 'ds-badge--success'
                        : 'ds-badge--warning'
                    }`}
                  >
                    {member.verified ? '✓ Verified' : 'Pending review'}
                  </span>
                </div>

                <p className="ds-subtitle">
                  {member.bio || 'No intro added yet.'}
                </p>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr',
                    gap: '0.35rem',
                    fontSize: '0.82rem',
                    color: 'var(--text-secondary)',
                    borderTop: '1px solid var(--border-default)',
                    paddingTop: '0.75rem',
                  }}
                >
                  <div>
                    <strong>Experience:</strong>{' '}
                    {member.experience || 'Not specified'}
                  </div>
                  <div>
                    <strong>Availability:</strong>{' '}
                    {member.availability || 'Not specified'}
                  </div>
                  {member.skills && (
                    <div>
                      <strong>Skills:</strong> {member.skills}
                    </div>
                  )}
                </div>
              </CardBody>
              {signedIn && (
                <CardFooter>
                  {member.isSelf ? (
                    <span className="ds-badge ds-badge--info">You</span>
                  ) : member.connection?.status === 'connected' ? (
                    <div className="ds-row" style={{ width: '100%', justifyContent: 'space-between' }}>
                      <span className="ds-badge ds-badge--success">Connected</span>
                      <Button
                        variant="danger"
                        size="sm"
                        loading={busyMemberId === member.id}
                        onClick={() =>
                          runConnectionAction(
                            member.id,
                            () => deleteConnection(member.connection.connectionId),
                            `Removed connection with ${member.fullName}.`
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ) : member.connection?.status === 'outgoing_pending' ? (
                    <div className="ds-row" style={{ width: '100%', justifyContent: 'space-between' }}>
                      <span className="ds-badge ds-badge--warning">Request sent</span>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={busyMemberId === member.id}
                        onClick={() =>
                          runConnectionAction(
                            member.id,
                            () => deleteConnection(member.connection.connectionId),
                            `Cancelled request to ${member.fullName}.`
                          )
                        }
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : member.connection?.status === 'incoming_pending' ? (
                    <div className="ds-row" style={{ width: '100%', justifyContent: 'flex-end' }}>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={busyMemberId === member.id}
                        onClick={() =>
                          runConnectionAction(
                            member.id,
                            () => acceptConnection(member.connection.connectionId),
                            `Connected with ${member.fullName}.`
                          )
                        }
                      >
                        Accept
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyMemberId === member.id}
                        onClick={() =>
                          runConnectionAction(
                            member.id,
                            () => rejectConnection(member.connection.connectionId),
                            `Declined request from ${member.fullName}.`
                          )
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busyMemberId === member.id}
                      onClick={() =>
                        runConnectionAction(
                          member.id,
                          () => sendConnectionRequest(member.id),
                          `Connection request sent to ${member.fullName}.`
                        )
                      }
                    >
                      Connect
                    </Button>
                  )}
                </CardFooter>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
