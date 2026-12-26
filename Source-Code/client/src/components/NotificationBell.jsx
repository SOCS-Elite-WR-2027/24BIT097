import { useCallback, useEffect, useState } from 'react';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api.js';
import { Button, EmptyState, Modal } from './ui';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetchNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount ?? 0);
    } catch {
      // Quietly ignore polling errors
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [load]);

  async function handleMarkRead(id) {
    await markNotificationRead(id);
    await load();
  }

  async function handleMarkAll() {
    await markAllNotificationsRead();
    await load();
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Notifications (${unreadCount} unread)`}
        onClick={() => {
          setOpen(true);
          load();
        }}
      >
        🔔 {unreadCount > 0 && <span className="ds-badge ds-badge--warning">{unreadCount}</span>}
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        footer={
          <>
            {unreadCount > 0 && (
              <Button variant="secondary" onClick={handleMarkAll}>
                Mark all read
              </Button>
            )}
            <Button variant="primary" onClick={() => setOpen(false)}>
              Close
            </Button>
          </>
        }
      >
        {notifications.length === 0 ? (
          <EmptyState
            icon="🔔"
            title="All caught up"
            description="Updates for connections, requests, offers, messages, and reviews will appear here."
          />
        ) : (
          <ul className="ds-list">
            {notifications.map((n) => (
              <li className="ds-list__item" key={n.id}>
                <div>
                  <strong>
                    {!n.isRead ? '• ' : ''}
                    {n.title}
                  </strong>
                  <span className="ds-list__meta">{n.message}</span>
                  <span className="ds-list__meta">{n.createdAt}</span>
                </div>
                {!n.isRead && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleMarkRead(n.id)}
                  >
                    Mark read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
