import { getDb } from './db.js';
import { requireAuth, requireRole, serializeUser } from './session.js';

function toMinutes(timeStr) {
  if (typeof timeStr !== 'string') return NaN;
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return NaN;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return NaN;
  return h * 60 + m;
}

function logAdminAction(db, adminUser, action, targetType, targetId, details = '') {
  db.prepare(
    `INSERT INTO admin_audit_logs (admin_id, admin_name, action, target_type, target_id, details)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(adminUser.id, adminUser.fullName, action, targetType, targetId ?? null, details);
}

function notify(db, userId, title, message) {
  if (!userId) return;
  db.prepare(
    'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)'
  ).run(userId, title, message);
}

function isBlockedEitherWay(db, userA, userB) {
  const row = db
    .prepare(
      `SELECT id FROM blocks
       WHERE (blocker_id = ? AND blocked_id = ?)
          OR (blocker_id = ? AND blocked_id = ?)
       LIMIT 1`
    )
    .get(userA, userB, userB, userA);
  return Boolean(row);
}

function canMessageUser(db, userA, userB) {
  if (userA === userB) return false;
  if (isBlockedEitherWay(db, userA, userB)) return false;

  const conn = db
    .prepare(
      `SELECT id FROM connections
       WHERE status = 'accepted'
         AND ((requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?))
       LIMIT 1`
    )
    .get(userA, userB, userB, userA);
  if (conn) return true;

  const sharedExchange = db
    .prepare(
      `SELECT r.id FROM care_requests r
       JOIN care_offers o ON o.request_id = r.id
       WHERE o.status = 'accepted'
         AND r.status IN ('accepted', 'active', 'in_progress', 'completed')
         AND ((r.parent_id = ? AND o.caregiver_id = ?) OR (r.parent_id = ? AND o.caregiver_id = ?))
       LIMIT 1`
    )
    .get(userA, userB, userB, userA);
  return Boolean(sharedExchange);
}

export function registerExtendedRoutes(app) {
  // ===== 14. Caregiver Help Offers (Explore Caregivers) =====
  app.get('/api/caregiver-offers', (req, res) => {
    try {
      const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const location =
        typeof req.query?.location === 'string'
          ? req.query.location.trim().toLowerCase()
          : '';
      const date = typeof req.query?.date === 'string' ? req.query.date.trim() : '';
      const age =
        typeof req.query?.age === 'string' ? req.query.age.trim().toLowerCase() : '';

      const db = getDb();
      const conditions = ['u.suspended = 0'];
      const params = [];

      if (location) {
        conditions.push('LOWER(o.neighbourhood) = ?');
        params.push(location);
      }
      if (date) {
        conditions.push('o.offer_date = ?');
        params.push(date);
      }
      if (age) {
        conditions.push('LOWER(o.preferred_ages) LIKE ?');
        params.push(`%${age}%`);
      }
      if (q) {
        const pattern = `%${q}%`;
        conditions.push(
          '(LOWER(o.title) LIKE ? OR LOWER(o.skills) LIKE ? OR LOWER(o.experience) LIKE ? OR LOWER(o.neighbourhood) LIKE ? OR LOWER(u.full_name) LIKE ?)'
        );
        params.push(pattern, pattern, pattern, pattern, pattern);
      }

      const rows = db
        .prepare(
          `SELECT o.id, o.caregiver_id, o.title, o.offer_date, o.start_time, o.end_time,
                  o.neighbourhood, o.experience, o.skills, o.preferred_ages, o.notes,
                  o.created_at, o.updated_at,
                  u.full_name AS caregiver_name, u.photo_data AS caregiver_photo,
                  u.verified AS caregiver_verified,
                  (SELECT ROUND(AVG(rv.rating), 1) FROM reviews rv WHERE rv.reviewee_id = o.caregiver_id) AS avg_rating,
                  (SELECT COUNT(*) FROM reviews rv WHERE rv.reviewee_id = o.caregiver_id) AS review_count
           FROM caregiver_help_offers o
           JOIN users u ON u.id = o.caregiver_id
           WHERE ${conditions.join(' AND ')}
           ORDER BY u.verified DESC, o.offer_date ASC, o.id DESC`
        )
        .all(...params);

      const locations = db
        .prepare(
          `SELECT DISTINCT neighbourhood FROM caregiver_help_offers
           WHERE TRIM(neighbourhood) != ''
           ORDER BY neighbourhood COLLATE NOCASE ASC`
        )
        .all()
        .map((r) => r.neighbourhood);

      return res.json({
        offers: rows.map((r) => ({
          id: r.id,
          caregiverId: r.caregiver_id,
          caregiverName: r.caregiver_name,
          caregiverPhoto: r.caregiver_photo || null,
          caregiverVerified: r.caregiver_verified === 1,
          avgRating: r.avg_rating ?? null,
          reviewCount: r.review_count ?? 0,
          title: r.title,
          offerDate: r.offer_date,
          startTime: r.start_time,
          endTime: r.end_time,
          neighbourhood: r.neighbourhood,
          experience: r.experience,
          skills: r.skills,
          preferredAges: r.preferred_ages,
          notes: r.notes,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
        locations,
      });
    } catch {
      return res.status(500).json({ error: 'Unable to load caregiver offers.' });
    }
  });

  app.post(
    '/api/caregiver-offers',
    requireAuth,
    requireRole('caregiver'),
    (req, res) => {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const offerDate =
        typeof req.body?.offerDate === 'string' ? req.body.offerDate.trim() : '';
      const startTime =
        typeof req.body?.startTime === 'string' ? req.body.startTime.trim() : '';
      const endTime =
        typeof req.body?.endTime === 'string' ? req.body.endTime.trim() : '';
      const neighbourhood =
        typeof req.body?.neighbourhood === 'string'
          ? req.body.neighbourhood.trim()
          : req.auth.user.neighbourhood;
      const experience =
        typeof req.body?.experience === 'string' ? req.body.experience.trim() : '';
      const skills = typeof req.body?.skills === 'string' ? req.body.skills.trim() : '';
      const preferredAges =
        typeof req.body?.preferredAges === 'string'
          ? req.body.preferredAges.trim()
          : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

      const fields = {};
      if (title.length < 3) fields.title = 'Please enter a title (3+ characters).';
      if (!offerDate) fields.offerDate = 'Please select a date.';
      const sm = toMinutes(startTime);
      const em = toMinutes(endTime);
      if (!Number.isFinite(sm)) fields.startTime = 'Select a valid start time.';
      if (!Number.isFinite(em) || em <= sm) {
        fields.endTime = 'End time must be after start time.';
      }
      if (!neighbourhood) fields.neighbourhood = 'Please enter a neighbourhood.';

      if (Object.keys(fields).length > 0) {
        return res.status(400).json({
          error: 'Please fix the highlighted fields.',
          fields,
        });
      }

      const db = getDb();
      const result = db
        .prepare(
          `INSERT INTO caregiver_help_offers
             (caregiver_id, title, offer_date, start_time, end_time, neighbourhood, experience, skills, preferred_ages, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.auth.user.id,
          title,
          offerDate,
          startTime,
          endTime,
          neighbourhood,
          experience,
          skills,
          preferredAges,
          notes
        );

      db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
        req.auth.user.id,
        `Posted caregiver offer: "${title}" on ${offerDate}.`
      );

      return res.status(201).json({
        id: result.lastInsertRowid,
        message: 'Caregiver offer posted.',
      });
    }
  );

  app.put(
    '/api/caregiver-offers/:id',
    requireAuth,
    requireRole('caregiver'),
    (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid offer ID.' });
      }
      const db = getDb();
      const existing = db
        .prepare('SELECT id FROM caregiver_help_offers WHERE id = ? AND caregiver_id = ?')
        .get(id, req.auth.user.id);
      if (!existing) {
        return res.status(404).json({ error: 'Offer not found or not yours.' });
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const offerDate =
        typeof req.body?.offerDate === 'string' ? req.body.offerDate.trim() : '';
      const startTime =
        typeof req.body?.startTime === 'string' ? req.body.startTime.trim() : '';
      const endTime =
        typeof req.body?.endTime === 'string' ? req.body.endTime.trim() : '';
      const neighbourhood =
        typeof req.body?.neighbourhood === 'string'
          ? req.body.neighbourhood.trim()
          : '';
      const experience =
        typeof req.body?.experience === 'string' ? req.body.experience.trim() : '';
      const skills = typeof req.body?.skills === 'string' ? req.body.skills.trim() : '';
      const preferredAges =
        typeof req.body?.preferredAges === 'string'
          ? req.body.preferredAges.trim()
          : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

      const sm = toMinutes(startTime);
      const em = toMinutes(endTime);
      if (title.length < 3 || !offerDate || !Number.isFinite(sm) || !Number.isFinite(em) || em <= sm || !neighbourhood) {
        return res.status(400).json({ error: 'Please complete all required fields with valid times.' });
      }

      db.prepare(
        `UPDATE caregiver_help_offers
         SET title = ?, offer_date = ?, start_time = ?, end_time = ?, neighbourhood = ?,
             experience = ?, skills = ?, preferred_ages = ?, notes = ?, updated_at = datetime('now')
         WHERE id = ? AND caregiver_id = ?`
      ).run(
        title,
        offerDate,
        startTime,
        endTime,
        neighbourhood,
        experience,
        skills,
        preferredAges,
        notes,
        id,
        req.auth.user.id
      );

      return res.json({ updated: true, id });
    }
  );

  app.delete(
    '/api/caregiver-offers/:id',
    requireAuth,
    requireRole('caregiver'),
    (req, res) => {
      const id = Number(req.params.id);
      const db = getDb();
      const result = db
        .prepare('DELETE FROM caregiver_help_offers WHERE id = ? AND caregiver_id = ?')
        .run(id, req.auth.user.id);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Offer not found or not yours.' });
      }
      return res.json({ deleted: true, id });
    }
  );

  // ===== 15. Exchange Lifecycle Management (timestamps + dual sync) =====
  app.patch('/api/requests/:id/lifecycle', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const status =
      typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const allowed = new Set([
      'pending',
      'accepted',
      'rejected',
      'in_progress',
      'active',
      'completed',
      'cancelled',
    ]);
    if (!Number.isInteger(id) || id <= 0 || !allowed.has(status)) {
      return res.status(400).json({ error: 'Invalid request ID or stage.' });
    }

    const db = getDb();
    const requestRow = db.prepare('SELECT * FROM care_requests WHERE id = ?').get(id);
    if (!requestRow) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    const acceptedOffer = db
      .prepare(
        `SELECT caregiver_id, caregiver_name FROM care_offers
         WHERE request_id = ? AND status = 'accepted' LIMIT 1`
      )
      .get(id);

    const userId = req.auth.user.id;
    const isParent = requestRow.parent_id === userId;
    const isCaregiver = acceptedOffer?.caregiver_id === userId;
    const isAdmin = req.auth.user.role === 'admin';

    if (!isParent && !isCaregiver && !isAdmin) {
      return res.status(403).json({
        error: 'Only participants or administrators can update this exchange.',
      });
    }

    const tsColMap = {
      accepted: 'accepted_at',
      rejected: 'rejected_at',
      in_progress: 'started_at',
      active: 'started_at',
      completed: 'completed_at',
      cancelled: 'cancelled_at',
    };
    const tsCol = tsColMap[status];

    if (tsCol) {
      db.prepare(
        `UPDATE care_requests
         SET status = ?, ${tsCol} = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(status, id);
    } else {
      db.prepare(
        `UPDATE care_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(status, id);
    }

    const summary = `Exchange "${requestRow.title}" moved to ${status.replace('_', ' ')}.`;
    db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
      requestRow.parent_id,
      summary
    );
    notify(db, requestRow.parent_id, 'Exchange status updated', summary);

    if (acceptedOffer?.caregiver_id) {
      db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
        acceptedOffer.caregiver_id,
        summary
      );
      notify(db, acceptedOffer.caregiver_id, 'Exchange status updated', summary);
    }

    const updated = db
      .prepare(
        `SELECT id, status, accepted_at, rejected_at, started_at, completed_at, cancelled_at, updated_at
         FROM care_requests WHERE id = ?`
      )
      .get(id);

    return res.json({ request: updated });
  });

  // ===== 16. Private Messaging =====
  app.get('/api/messages/conversations', requireAuth, (req, res) => {
    const db = getDb();
    const userId = req.auth.user.id;

    // Gather eligible partners: accepted connections + accepted exchange partners
    const connPartners = db
      .prepare(
        `SELECT DISTINCT CASE WHEN requester_id = ? THEN recipient_id ELSE requester_id END AS partner_id
         FROM connections
         WHERE status = 'accepted' AND (requester_id = ? OR recipient_id = ?)`
      )
      .all(userId, userId, userId)
      .map((r) => r.partner_id);

    const exchangePartners = db
      .prepare(
        `SELECT DISTINCT CASE WHEN r.parent_id = ? THEN o.caregiver_id ELSE r.parent_id END AS partner_id
         FROM care_requests r
         JOIN care_offers o ON o.request_id = r.id
         WHERE o.status = 'accepted'
           AND o.caregiver_id IS NOT NULL
           AND (r.parent_id = ? OR o.caregiver_id = ?)`
      )
      .all(userId, userId, userId)
      .map((r) => r.partner_id);

    const partnerIds = [...new Set([...connPartners, ...exchangePartners])].filter(
      (pid) => pid && pid !== userId && !isBlockedEitherWay(db, userId, pid)
    );

    const conversations = partnerIds
      .map((pid) => {
        const u = db
          .prepare(
            `SELECT id, full_name, role, neighbourhood, photo_data, verified
             FROM users WHERE id = ?`
          )
          .get(pid);
        if (!u) return null;

        const last = db
          .prepare(
            `SELECT id, sender_id, body, created_at
             FROM messages
             WHERE (sender_id = ? AND recipient_id = ?)
                OR (sender_id = ? AND recipient_id = ?)
             ORDER BY id DESC LIMIT 1`
          )
          .get(userId, pid, pid, userId);

        const unread = db
          .prepare(
            `SELECT COUNT(*) AS count FROM messages
             WHERE sender_id = ? AND recipient_id = ? AND is_read = 0`
          )
          .get(pid, userId);

        return {
          partner: {
            id: u.id,
            fullName: u.full_name,
            role: u.role,
            neighbourhood: u.neighbourhood,
            photo: u.photo_data || null,
            verified: u.verified === 1,
          },
          lastMessage: last
            ? {
                body: last.body,
                senderId: last.sender_id,
                createdAt: last.created_at,
              }
            : null,
          unreadCount: unread?.count ?? 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const ta = a.lastMessage?.createdAt || '';
        const tb = b.lastMessage?.createdAt || '';
        return tb.localeCompare(ta);
      });

    return res.json({ conversations });
  });

  app.get('/api/messages/:partnerId', requireAuth, (req, res) => {
    const partnerId = Number(req.params.partnerId);
    const userId = req.auth.user.id;
    const db = getDb();

    if (!Number.isInteger(partnerId) || !canMessageUser(db, userId, partnerId)) {
      return res.status(403).json({
        error: 'Messaging is available only between connected members or accepted exchange participants.',
      });
    }

    db.prepare(
      'UPDATE messages SET is_read = 1 WHERE sender_id = ? AND recipient_id = ? AND is_read = 0'
    ).run(partnerId, userId);

    const messages = db
      .prepare(
        `SELECT id, sender_id, recipient_id, body, is_read, created_at
         FROM messages
         WHERE (sender_id = ? AND recipient_id = ?)
            OR (sender_id = ? AND recipient_id = ?)
         ORDER BY id ASC`
      )
      .all(userId, partnerId, partnerId, userId)
      .map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        recipientId: m.recipient_id,
        body: m.body,
        isRead: m.is_read === 1,
        createdAt: m.created_at,
      }));

    return res.json({ messages });
  });

  app.post('/api/messages/:partnerId', requireAuth, (req, res) => {
    const partnerId = Number(req.params.partnerId);
    const userId = req.auth.user.id;
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const db = getDb();

    if (!body) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }
    if (!Number.isInteger(partnerId) || !canMessageUser(db, userId, partnerId)) {
      return res.status(403).json({
        error: 'You can only message connected members or accepted exchange participants.',
      });
    }

    const result = db
      .prepare(
        'INSERT INTO messages (sender_id, recipient_id, body) VALUES (?, ?, ?)'
      )
      .run(userId, partnerId, body);

    notify(
      db,
      partnerId,
      'New message',
      `${req.auth.user.fullName}: ${body.slice(0, 80)}`
    );

    const created = db
      .prepare('SELECT id, sender_id, recipient_id, body, is_read, created_at FROM messages WHERE id = ?')
      .get(result.lastInsertRowid);

    return res.status(201).json({
      message: {
        id: created.id,
        senderId: created.sender_id,
        recipientId: created.recipient_id,
        body: created.body,
        isRead: created.is_read === 1,
        createdAt: created.created_at,
      },
    });
  });

  // ===== 17. Notifications Bell & Read State =====
  app.get('/api/notifications', requireAuth, (req, res) => {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, title, message, is_read, created_at
         FROM notifications
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 30`
      )
      .all(req.auth.user.id);

    const notifications = rows.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      isRead: n.is_read === 1,
      createdAt: n.created_at,
    }));

    return res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.prepare(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?'
    ).run(id, req.auth.user.id);
    return res.json({ updated: true, id });
  });

  // ===== 18. Availability Calendar (with overlap prevention) =====
  app.get('/api/availability/calendar', requireAuth, (req, res) => {
    const db = getDb();
    const userId = req.auth.user.id;
    const requestedCaregiverId = Number(req.query?.caregiverId);

    if (req.auth.user.role === 'caregiver' && !requestedCaregiverId) {
      const slots = db
        .prepare(
          `SELECT id, caregiver_id, day_date, start_time, end_time, time_slot, neighbourhood, notes, created_at
           FROM caregiver_availability
           WHERE caregiver_id = ?
           ORDER BY day_date ASC, start_time ASC, id DESC`
        )
        .all(userId);
      return res.json({ slots });
    }

    // Parents/admins can view verified or connected caregivers' availability
    const slots = db
      .prepare(
        `SELECT a.id, a.caregiver_id, a.day_date, a.start_time, a.end_time, a.time_slot, a.neighbourhood, a.notes,
                u.full_name AS caregiver_name, u.verified AS caregiver_verified
         FROM caregiver_availability a
         JOIN users u ON u.id = a.caregiver_id
         WHERE u.suspended = 0
           AND (? IS NULL OR a.caregiver_id = ?)
         ORDER BY a.day_date ASC, a.start_time ASC`
      )
      .all(
        Number.isInteger(requestedCaregiverId) && requestedCaregiverId > 0
          ? requestedCaregiverId
          : null,
        Number.isInteger(requestedCaregiverId) && requestedCaregiverId > 0
          ? requestedCaregiverId
          : null
      );

    return res.json({ slots });
  });

  app.post(
    '/api/availability/slots',
    requireAuth,
    requireRole('caregiver'),
    (req, res) => {
      const dayDate =
        typeof req.body?.dayDate === 'string' ? req.body.dayDate.trim() : '';
      const startTime =
        typeof req.body?.startTime === 'string' ? req.body.startTime.trim() : '';
      const endTime =
        typeof req.body?.endTime === 'string' ? req.body.endTime.trim() : '';
      const neighbourhood =
        typeof req.body?.neighbourhood === 'string'
          ? req.body.neighbourhood.trim()
          : req.auth.user.neighbourhood;
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

      const sm = toMinutes(startTime);
      const em = toMinutes(endTime);
      if (!dayDate || !Number.isFinite(sm) || !Number.isFinite(em) || em <= sm || !neighbourhood) {
        return res.status(400).json({
          error: 'Please enter a valid date, start time, end time, and neighbourhood.',
        });
      }

      const db = getDb();
      const existing = db
        .prepare(
          `SELECT id, start_time, end_time FROM caregiver_availability
           WHERE caregiver_id = ? AND day_date = ?`
        )
        .all(req.auth.user.id, dayDate);

      const overlaps = existing.some((s) => {
        const es = toMinutes(s.start_time);
        const ee = toMinutes(s.end_time);
        if (!Number.isFinite(es) || !Number.isFinite(ee)) return false;
        return sm < ee && em > es;
      });

      if (overlaps) {
        return res.status(409).json({
          error: 'This time slot overlaps with an existing availability entry on the same day.',
        });
      }

      const timeSlot = `${startTime} – ${endTime}`;
      const result = db
        .prepare(
          `INSERT INTO caregiver_availability (caregiver_id, day_date, start_time, end_time, time_slot, neighbourhood, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(req.auth.user.id, dayDate, startTime, endTime, timeSlot, neighbourhood, notes);

      return res.status(201).json({
        id: result.lastInsertRowid,
        day_date: dayDate,
        start_time: startTime,
        end_time: endTime,
        time_slot: timeSlot,
        neighbourhood,
        notes,
      });
    }
  );

  // ===== 19. Reviews & Ratings =====
  app.get('/api/reviews/user/:userId', (req, res) => {
    const userId = Number(req.params.userId);
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT rv.id, rv.request_id, rv.rating, rv.comment, rv.created_at,
                u.full_name AS reviewer_name, r.title AS request_title
         FROM reviews rv
         JOIN users u ON u.id = rv.reviewer_id
         JOIN care_requests r ON r.id = rv.request_id
         WHERE rv.reviewee_id = ?
         ORDER BY rv.id DESC`
      )
      .all(userId);

    const avg =
      rows.length > 0
        ? Math.round((rows.reduce((sum, r) => sum + r.rating, 0) / rows.length) * 10) / 10
        : null;

    return res.json({
      averageRating: avg,
      reviewCount: rows.length,
      reviews: rows,
    });
  });

  app.post('/api/reviews', requireAuth, (req, res) => {
    const requestId = Number(req.body?.requestId);
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

    if (!Number.isInteger(requestId) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Please provide a rating from 1 to 5 stars.' });
    }

    const db = getDb();
    const requestRow = db.prepare('SELECT * FROM care_requests WHERE id = ?').get(requestId);
    if (!requestRow || requestRow.status !== 'completed') {
      return res.status(400).json({
        error: 'Reviews can only be submitted after an exchange is completed.',
      });
    }

    const acceptedOffer = db
      .prepare(
        "SELECT caregiver_id FROM care_offers WHERE request_id = ? AND status = 'accepted' LIMIT 1"
      )
      .get(requestId);

    const reviewerId = req.auth.user.id;
    let revieweeId = null;
    if (requestRow.parent_id === reviewerId && acceptedOffer?.caregiver_id) {
      revieweeId = acceptedOffer.caregiver_id;
    } else if (acceptedOffer?.caregiver_id === reviewerId) {
      revieweeId = requestRow.parent_id;
    }

    if (!revieweeId) {
      return res.status(403).json({
        error: 'Only participants in this completed exchange can leave a review.',
      });
    }

    try {
      const result = db
        .prepare(
          `INSERT INTO reviews (request_id, reviewer_id, reviewee_id, rating, comment)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(requestId, reviewerId, revieweeId, rating, comment);

      notify(
        db,
        revieweeId,
        'New review received',
        `${req.auth.user.fullName} left a ${rating}-star review for "${requestRow.title}".`
      );

      return res.status(201).json({
        id: result.lastInsertRowid,
        message: 'Thank you for sharing your review.',
      });
    } catch (error) {
      if (String(error).includes('UNIQUE constraint failed')) {
        return res.status(409).json({
          error: 'You have already submitted a review for this exchange.',
        });
      }
      return res.status(500).json({ error: 'Could not save review.' });
    }
  });

  // ===== 22. Safety, Privacy, Reports & Blocking =====
  app.get('/api/privacy', requireAuth, (req, res) => {
    const db = getDb();
    const row = db
      .prepare('SELECT privacy_share_contact, consent_contact_at FROM users WHERE id = ?')
      .get(req.auth.user.id);
    const blocks = db
      .prepare(
        `SELECT b.id, b.blocked_id, u.full_name, u.role, u.neighbourhood, b.created_at
         FROM blocks b
         JOIN users u ON u.id = b.blocked_id
         WHERE b.blocker_id = ?
         ORDER BY b.id DESC`
      )
      .all(req.auth.user.id);
    return res.json({
      privacyShareContact: row?.privacy_share_contact === 1,
      consentContactAt: row?.consent_contact_at || null,
      blockedUsers: blocks,
    });
  });

  app.put('/api/privacy', requireAuth, (req, res) => {
    const share = Boolean(req.body?.privacyShareContact);
    const db = getDb();
    db.prepare(
      `UPDATE users
       SET privacy_share_contact = ?,
           consent_contact_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
       WHERE id = ?`
    ).run(share ? 1 : 0, share ? 1 : 0, req.auth.user.id);
    return res.json({
      privacyShareContact: share,
      message: share
        ? 'Consent saved: contact details may be shared with accepted exchange partners.'
        : 'Privacy updated: your contact details remain hidden.',
    });
  });

  app.post('/api/blocks', requireAuth, (req, res) => {
    const blockedId = Number(req.body?.blockedId);
    if (!Number.isInteger(blockedId) || blockedId === req.auth.user.id) {
      return res.status(400).json({ error: 'Invalid user to block.' });
    }
    const db = getDb();
    db.prepare(
      'INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)'
    ).run(req.auth.user.id, blockedId);
    return res.status(201).json({ blocked: true, blockedId });
  });

  app.delete('/api/blocks/:blockedId', requireAuth, (req, res) => {
    const blockedId = Number(req.params.blockedId);
    const db = getDb();
    db.prepare('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?').run(
      req.auth.user.id,
      blockedId
    );
    return res.json({ unblocked: true, blockedId });
  });

  app.post('/api/reports', requireAuth, (req, res) => {
    const targetType =
      typeof req.body?.targetType === 'string'
        ? req.body.targetType.trim().toLowerCase()
        : '';
    const targetId = Number(req.body?.targetId);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!['user', 'request', 'offer'].includes(targetType) || !Number.isInteger(targetId) || reason.length < 5) {
      return res.status(400).json({
        error: 'Please select what to report and describe the concern (5+ characters).',
      });
    }

    const db = getDb();
    const result = db
      .prepare(
        `INSERT INTO reports (reporter_id, target_type, target_id, reason)
         VALUES (?, ?, ?, ?)`
      )
      .run(req.auth.user.id, targetType, targetId, reason);

    return res.status(201).json({
      id: result.lastInsertRowid,
      message: 'Report submitted for administrator review. Thank you for helping keep CareConnect safe.',
    });
  });

  // ===== 20 & 21. Administrator Dashboard, Management & Audit Logs =====
  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (req, res) => {
    const db = getDb();
    const userCounts = db
      .prepare(
        `SELECT
           COUNT(*) AS totalUsers,
           SUM(CASE WHEN role = 'parent' THEN 1 ELSE 0 END) AS parents,
           SUM(CASE WHEN role = 'caregiver' THEN 1 ELSE 0 END) AS caregivers,
           SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins,
           SUM(CASE WHEN role = 'caregiver' AND verified = 1 THEN 1 ELSE 0 END) AS verifiedCaregivers,
           SUM(CASE WHEN suspended = 1 THEN 1 ELSE 0 END) AS suspendedUsers
         FROM users`
      )
      .get();

    const reqCounts = db
      .prepare(
        `SELECT
           COUNT(*) AS totalRequests,
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
           SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS accepted,
           SUM(CASE WHEN status IN ('active', 'in_progress') THEN 1 ELSE 0 END) AS active,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
           SUM(CASE WHEN status IN ('rejected', 'cancelled') THEN 1 ELSE 0 END) AS closed
         FROM care_requests`
      )
      .get();

    const reportCounts = db
      .prepare(
        `SELECT
           COUNT(*) AS totalReports,
           SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openReports
         FROM reports`
      )
      .get();

    const requests = db
      .prepare(
        `SELECT r.id, r.title, r.status, r.neighbourhood, r.date_time, r.help_type,
                u.full_name AS parent_name
         FROM care_requests r
         JOIN users u ON u.id = r.parent_id
         ORDER BY r.id DESC LIMIT 25`
      )
      .all();

    const reports = db
      .prepare(
        `SELECT rp.*, u.full_name AS reporter_name
         FROM reports rp
         JOIN users u ON u.id = rp.reporter_id
         ORDER BY CASE WHEN rp.status = 'open' THEN 0 ELSE 1 END, rp.id DESC
         LIMIT 30`
      )
      .all();

    const auditLogs = db
      .prepare('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 30')
      .all();

    const activityChart = [
      { label: 'Pending', value: reqCounts?.pending ?? 0, color: '#d97706' },
      { label: 'Accepted', value: reqCounts?.accepted ?? 0, color: '#2563eb' },
      { label: 'Active', value: reqCounts?.active ?? 0, color: '#0d9488' },
      { label: 'Completed', value: reqCounts?.completed ?? 0, color: '#16a34a' },
      { label: 'Closed', value: reqCounts?.closed ?? 0, color: '#dc2626' },
    ];

    return res.json({
      stats: {
        totalUsers: userCounts?.totalUsers ?? 0,
        parents: userCounts?.parents ?? 0,
        caregivers: userCounts?.caregivers ?? 0,
        admins: userCounts?.admins ?? 0,
        verifiedCaregivers: userCounts?.verifiedCaregivers ?? 0,
        suspendedUsers: userCounts?.suspendedUsers ?? 0,
        totalRequests: reqCounts?.totalRequests ?? 0,
        pendingRequests: reqCounts?.pending ?? 0,
        activeExchanges: reqCounts?.active ?? 0,
        completedExchanges: reqCounts?.completed ?? 0,
        openReports: reportCounts?.openReports ?? 0,
        totalReports: reportCounts?.totalReports ?? 0,
      },
      activityChart,
      requests,
      reports,
      auditLogs,
    });
  });

  app.get('/api/admin/users', requireAuth, requireRole('admin'), (req, res) => {
    const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const role = typeof req.query?.role === 'string' ? req.query.role.trim().toLowerCase() : '';
    const status = typeof req.query?.status === 'string' ? req.query.status.trim().toLowerCase() : '';

    const conditions = ['1 = 1'];
    const params = [];

    if (['parent', 'caregiver', 'admin'].includes(role)) {
      conditions.push('role = ?');
      params.push(role);
    }
    if (status === 'suspended') {
      conditions.push('suspended = 1');
    } else if (status === 'active') {
      conditions.push('suspended = 0');
    }
    if (q) {
      const p = `%${q}%`;
      conditions.push('(LOWER(full_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(neighbourhood) LIKE ?)');
      params.push(p, p, p);
    }

    const db = getDb();
    const users = db
      .prepare(
        `SELECT * FROM users WHERE ${conditions.join(' AND ')} ORDER BY id DESC LIMIT 100`
      )
      .all(...params)
      .map(serializeUser);

    return res.json({ users });
  });

  app.patch('/api/admin/users/:id/suspend', requireAuth, requireRole('admin'), (req, res) => {
    const targetId = Number(req.params.id);
    const suspended = Boolean(req.body?.suspended);
    if (targetId === req.auth.user.id) {
      return res.status(400).json({ error: 'You cannot suspend your own admin account.' });
    }
    const db = getDb();
    const user = db.prepare('SELECT id, full_name FROM users WHERE id = ?').get(targetId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    db.prepare('UPDATE users SET suspended = ? WHERE id = ?').run(suspended ? 1 : 0, targetId);
    if (suspended) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
    }
    logAdminAction(
      db,
      req.auth.user,
      suspended ? 'SUSPEND_USER' : 'RESTORE_USER',
      'user',
      targetId,
      `${suspended ? 'Suspended' : 'Restored'} account for ${user.full_name}`
    );
    return res.json({ id: targetId, suspended });
  });

  app.patch('/api/admin/users/:id/verify', requireAuth, requireRole('admin'), (req, res) => {
    const targetId = Number(req.params.id);
    const verified = Boolean(req.body?.verified);
    const db = getDb();
    const user = db.prepare('SELECT id, full_name FROM users WHERE id = ?').get(targetId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    db.prepare('UPDATE users SET verified = ? WHERE id = ?').run(verified ? 1 : 0, targetId);
    notify(
      db,
      targetId,
      verified ? 'Account verified' : 'Verification updated',
      verified
        ? 'An administrator has verified your CareConnect profile.'
        : 'Your verification badge was removed by an administrator.'
    );
    logAdminAction(
      db,
      req.auth.user,
      verified ? 'VERIFY_USER' : 'UNVERIFY_USER',
      'user',
      targetId,
      `${verified ? 'Verified' : 'Removed verification for'} ${user.full_name}`
    );
    return res.json({ id: targetId, verified });
  });

  app.delete('/api/admin/requests/:id', requireAuth, requireRole('admin'), (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const row = db.prepare('SELECT id, title FROM care_requests WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Request not found.' });

    db.prepare('DELETE FROM care_requests WHERE id = ?').run(id);
    logAdminAction(
      db,
      req.auth.user,
      'REMOVE_LISTING',
      'request',
      id,
      `Removed request listing "${row.title}"`
    );
    return res.json({ deleted: true, id });
  });

  app.patch('/api/admin/reports/:id', requireAuth, requireRole('admin'), (req, res) => {
    const id = Number(req.params.id);
    const status = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!['resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'Status must be resolved or dismissed.' });
    }
    const db = getDb();
    const existing = db.prepare('SELECT id, reason FROM reports WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Report not found.' });

    db.prepare(
      `UPDATE reports
       SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = datetime('now')
       WHERE id = ?`
    ).run(status, note, req.auth.user.id, id);

    logAdminAction(
      db,
      req.auth.user,
      status === 'resolved' ? 'RESOLVE_REPORT' : 'DISMISS_REPORT',
      'report',
      id,
      note || `Marked report #${id} as ${status}`
    );
    return res.json({ id, status });
  });
}
