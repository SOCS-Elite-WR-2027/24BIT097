import { useCallback, useEffect, useState } from 'react';
import {
  acceptConnection,
  deleteConnection,
  fetchConnections,
  rejectConnection,
} from '../api.js';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  LoadingBlock,
  StatusBanner,
} from './ui';

export default function ConnectionsView({ onBrowseDirectory }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchConnections();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load connections.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function runAction(connectionId, fn, successMessage) {
    setBusyId(connectionId);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(successMessage);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return <LoadingBlock message="Loading your connections..." />;
  }

  if (error && !data) {
    return (
      <ErrorState
        title="Could not load connections"
        description={error}
        action={
          <Button variant="danger" onClick={load}>
            Retry
          </Button>
        }
      />
    );
  }

  const incoming = data?.incoming || [];
  const outgoing = data?.outgoing || [];
  const connected = data?.connected || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="ds-grid-stats">
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Connected</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {connected.length}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Incoming Requests</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {incoming.length}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Sent Requests</span>
              <span className="ds-stat__value" style={{ fontSize: '1.5rem' }}>
                {outgoing.length}
              </span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="ds-stat">
              <span className="ds-stat__label">Find Members</span>
              <Button variant="primary" size="sm" onClick={onBrowseDirectory}>
                Browse Directory
              </Button>
            </div>
          </CardBody>
        </Card>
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

      {/* Incoming */}
      <Card>
        <CardHeader>
          <h3 className="ds-section-title">Incoming Requests</h3>
          <span
            className={`ds-badge ${
              incoming.length > 0 ? 'ds-badge--warning' : 'ds-badge--info'
            }`}
          >
            {incoming.length} pending
          </span>
        </CardHeader>
        <CardBody>
          {incoming.length === 0 ? (
            <EmptyState
              icon="Inbox"
              title="No incoming requests"
              description="When another member wants to connect with you, it will appear here."
            />
          ) : (
            <ul className="ds-list">
              {incoming.map((item) => (
                <li className="ds-list__item" key={item.connectionId}>
                  <div className="ds-row" style={{ gap: '0.75rem' }}>
                    {item.member.photo ? (
                      <img
                        src={item.member.photo}
                        alt={item.member.fullName}
                        className="ds-photo-preview"
                      />
                    ) : (
                      <div className="ds-photo-placeholder" aria-hidden="true">
                        {item.member.role === 'caregiver' ? '🤝' : '👪'}
                      </div>
                    )}
                    <div>
                      <strong>{item.member.fullName}</strong>
                      <span className="ds-list__meta">
                        {item.member.role} · 📍 {item.member.neighbourhood}
                      </span>
                    </div>
                  </div>
                  <div className="ds-row">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busyId === item.connectionId}
                      onClick={() =>
                        runAction(
                          item.connectionId,
                          () => acceptConnection(item.connectionId),
                          `Connected with ${item.member.fullName}.`
                        )
                      }
                    >
                      Accept
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyId === item.connectionId}
                      onClick={() =>
                        runAction(
                          item.connectionId,
                          () => rejectConnection(item.connectionId),
                          `Declined request from ${item.member.fullName}.`
                        )
                      }
                    >
                      Reject
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* Outgoing */}
      <Card>
        <CardHeader>
          <h3 className="ds-section-title">Sent Requests</h3>
          <span className="ds-badge ds-badge--info">
            {outgoing.length} awaiting reply
          </span>
        </CardHeader>
        <CardBody>
          {outgoing.length === 0 ? (
            <EmptyState
              icon="📤"
              title="No pending sent requests"
              description="Visit the Community Directory to send a connection request."
            />
          ) : (
            <ul className="ds-list">
              {outgoing.map((item) => (
                <li className="ds-list__item" key={item.connectionId}>
                  <div>
                    <strong>{item.member.fullName}</strong>
                    <span className="ds-list__meta">
                      {item.member.role} · 📍 {item.member.neighbourhood}
                    </span>
                  </div>
                  <div className="ds-row">
                    <span className="ds-badge ds-badge--warning">Pending</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busyId === item.connectionId}
                      onClick={() =>
                        runAction(
                          item.connectionId,
                          () => deleteConnection(item.connectionId),
                          `Cancelled request to ${item.member.fullName}.`
                        )
                      }
                    >
                      Cancel
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* Connected */}
      <Card>
        <CardHeader>
          <h3 className="ds-section-title">Connected Members</h3>
          <span className="ds-badge ds-badge--success">
            {connected.length} connected
          </span>
        </CardHeader>
        <CardBody>
          {connected.length === 0 ? (
            <EmptyState
              icon="🤝"
              title="No connections yet"
              description="Accept an incoming request or connect with someone in the Community Directory."
            />
          ) : (
            <ul className="ds-list">
              {connected.map((item) => (
                <li className="ds-list__item" key={item.connectionId}>
                  <div>
                    <strong>{item.member.fullName}</strong>
                    <span className="ds-list__meta">
                      {item.member.role} · 📍 {item.member.neighbourhood}
                    </span>
                  </div>
                  <div className="ds-row">
                    <span className="ds-badge ds-badge--success">Connected</span>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={busyId === item.connectionId}
                      onClick={() =>
                        runAction(
                          item.connectionId,
                          () => deleteConnection(item.connectionId),
                          `Removed connection with ${item.member.fullName}.`
                        )
                      }
                    >
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
