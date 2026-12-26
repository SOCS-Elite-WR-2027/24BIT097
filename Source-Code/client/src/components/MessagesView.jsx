import { useCallback, useEffect, useState } from 'react';
import { fetchConversations, fetchMessages, sendMessage } from '../api.js';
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

export default function MessagesView({ currentUser }) {
  const [conversations, setConversations] = useState([]);
  const [activePartner, setActivePartner] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadConversations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchConversations();
      const list = res.conversations || [];
      setConversations(list);
      setActivePartner((prev) => {
        if (prev && list.some((c) => c.partner.id === prev.id)) return prev;
        return list[0]?.partner || null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load messages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const loadThread = useCallback(async (partnerId) => {
    if (!partnerId) return;
    try {
      const res = await fetchMessages(partnerId);
      setMessages(res.messages || []);
      setConversations((prev) =>
        prev.map((c) =>
          c.partner.id === partnerId ? { ...c, unreadCount: 0 } : c
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load conversation.');
    }
  }, []);

  useEffect(() => {
    if (activePartner?.id) {
      loadThread(activePartner.id);
    }
  }, [activePartner, loadThread]);

  async function handleSend(event) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !activePartner) return;
    setSending(true);
    setError('');
    try {
      await sendMessage(activePartner.id, trimmed);
      setText('');
      await loadThread(activePartner.id);
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  if (loading && conversations.length === 0) {
    return <LoadingBlock message="Loading conversations..." />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {error && (
        <StatusBanner tone="error" onDismiss={() => setError('')}>
          {error}
        </StatusBanner>
      )}

      {conversations.length === 0 ? (
        <EmptyState
          icon="💬"
          title="No conversations yet"
          description="Messaging opens automatically once you connect with another member or share an accepted childcare exchange."
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '1rem',
            alignItems: 'start',
          }}
        >
          {/* Conversations List */}
          <Card>
            <CardHeader>
              <h2 className="ds-section-title">Conversations</h2>
              <Button variant="ghost" size="sm" onClick={loadConversations}>
                Refresh
              </Button>
            </CardHeader>
            <CardBody>
              <ul className="ds-list">
                {conversations.map((c) => {
                  const selected = activePartner?.id === c.partner.id;
                  return (
                    <li
                      key={c.partner.id}
                      className="ds-list__item"
                      style={{
                        cursor: 'pointer',
                        padding: '0.65rem',
                        borderRadius: '8px',
                        background: selected ? 'var(--accent-soft)' : 'transparent',
                      }}
                      onClick={() => setActivePartner(c.partner)}
                    >
                      <div style={{ minWidth: 0 }}>
                        <strong>{c.partner.fullName}</strong>
                        <span className="ds-list__meta">
                          {c.lastMessage
                            ? c.lastMessage.body.slice(0, 42)
                            : `${c.partner.role} · ${c.partner.neighbourhood}`}
                        </span>
                      </div>
                      {c.unreadCount > 0 && (
                        <span className="ds-badge ds-badge--warning">
                          {c.unreadCount} new
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>

          {/* Active Thread */}
          <Card style={{ gridColumn: 'span 1' }}>
            <CardHeader>
              <div>
                <h2 className="ds-section-title">
                  {activePartner ? activePartner.fullName : 'Select a chat'}
                </h2>
                {activePartner && (
                  <span className="ds-list__meta">
                    {activePartner.role} · 📍 {activePartner.neighbourhood}
                  </span>
                )}
              </div>
              {activePartner?.verified && (
                <span className="ds-badge ds-badge--success">✓ Verified</span>
              )}
            </CardHeader>
            <CardBody>
              <div
                style={{
                  minHeight: '220px',
                  maxHeight: '360px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                  padding: '0.5rem',
                  borderRadius: '10px',
                  background: 'var(--bg-subtle)',
                }}
              >
                {messages.length === 0 ? (
                  <p className="ds-subtitle" style={{ textAlign: 'center', margin: 'auto' }}>
                    Say hello to start your conversation.
                  </p>
                ) : (
                  messages.map((m) => {
                    const mine = m.senderId === currentUser.id;
                    return (
                      <div
                        key={m.id}
                        style={{
                          alignSelf: mine ? 'flex-end' : 'flex-start',
                          maxWidth: '82%',
                          padding: '0.55rem 0.85rem',
                          borderRadius: '12px',
                          background: mine ? 'var(--accent)' : 'var(--bg-surface)',
                          color: mine ? 'var(--accent-contrast)' : 'var(--text-primary)',
                          border: mine ? 'none' : '1px solid var(--border-default)',
                        }}
                      >
                        <div style={{ fontSize: '0.9rem' }}>{m.body}</div>
                        <div
                          style={{
                            fontSize: '0.7rem',
                            opacity: 0.78,
                            marginTop: '0.2rem',
                            textAlign: 'right',
                          }}
                        >
                          {m.createdAt}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <form className="ds-inline-form" onSubmit={handleSend}>
                <Input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write a private message..."
                  aria-label="Message text"
                />
                <Button type="submit" variant="primary" loading={sending} disabled={!text.trim()}>
                  Send
                </Button>
              </form>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
