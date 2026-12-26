import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { getDb, checkDbHealth, closeDb } from './db.js';
import {
  hashPassword,
  validateRegistration,
  verifyPassword,
} from './auth.js';
import {
  clearSessionCookie,
  createSession,
  deleteAllUserSessions,
  deleteSessionByRequest,
  generateToken,
  getSessionFromRequest,
  hashToken,
  requireAuth,
  requireRole,
  serializeUser,
  setSessionCookie,
} from './session.js';
import { registerExtendedRoutes } from './extendedRoutes.js';

const app = express();

// Ensure database connects and initializes schema on startup
getDb();

app.use(
  cors({
    origin: config.clientOrigin.split(',').map((origin) => origin.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));

// Health check (server + database)
app.get('/api/health', (_req, res) => {
  try {
    const db = checkDbHealth();
    res.json({
      status: 'ok',
      environment: config.nodeEnv,
      timestamp: new Date().toISOString(),
      database: db,
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Database health check failed',
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

// Auth: Register a parent or caregiver
app.post('/api/auth/register', (req, res) => {
  try {
    const validation = validateRegistration(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Please fix the highlighted fields and try again.',
        fields: validation.errors,
      });
    }

    const { fullName, email, phone, password, neighbourhood, role, photo } =
      validation.data;

    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email);

    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        fields: {
          email: 'This email address is already registered. Try another one.',
        },
      });
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, phone, password_hash, neighbourhood, role, photo_data)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(fullName, email, phone, passwordHash, neighbourhood, role, photo);

    const created = db
      .prepare(
        `SELECT id, full_name, email, phone, neighbourhood, role, photo_data, created_at
         FROM users WHERE id = ?`
      )
      .get(result.lastInsertRowid);

    return res.status(201).json({
      message: 'Account created successfully.',
      user: {
        id: created.id,
        fullName: created.full_name,
        email: created.email,
        phone: created.phone,
        neighbourhood: created.neighbourhood,
        role: created.role,
        photo: created.photo_data,
        createdAt: created.created_at,
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE constraint failed')) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        fields: {
          email: 'This email address is already registered. Try another one.',
        },
      });
    }
    return res.status(500).json({
      error: 'Unable to complete registration right now. Please try again.',
    });
  }
});

// Auth: Sign in with email & password (supports remember-me session cookie)
app.post('/api/auth/login', (req, res) => {
  try {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';
    const remember = Boolean(req.body?.remember);

    if (!email || !password) {
      return res.status(400).json({
        error: 'Please enter both your email and password.',
      });
    }

    const db = getDb();
    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email);

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return res.status(401).json({
        error: 'Invalid email or password.',
      });
    }

    if (userRow.suspended === 1) {
      return res.status(403).json({
        error: 'This account has been suspended by an administrator.',
      });
    }

    const { rawToken, expiresAt, maxAgeSeconds } = createSession(
      userRow.id,
      remember
    );
    setSessionCookie(res, rawToken, remember, maxAgeSeconds);

    return res.json({
      message: 'Signed in successfully.',
      remember,
      expiresAt,
      user: serializeUser(userRow),
    });
  } catch {
    return res.status(500).json({
      error: 'Unable to sign in right now. Please try again.',
    });
  }
});

// Auth: Restore current session
app.get('/api/auth/me', (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({ error: 'Not signed in.' });
  }
  return res.json({
    user: session.user,
    remember: session.remember,
    expiresAt: session.expiresAt,
  });
});

// Auth: Log out & clear session
app.post('/api/auth/logout', (req, res) => {
  try {
    deleteSessionByRequest(req);
  } catch {
    // Always clear client cookie even if row is already removed
  }
  clearSessionCookie(res);
  return res.json({ loggedOut: true });
});

// Auth: Request a single-use password reset token (15 min expiry)
app.post('/api/auth/forgot-password', (req, res) => {
  try {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';

    if (!email) {
      return res.status(400).json({ error: 'Please enter your email address.' });
    }

    const db = getDb();
    const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);

    let devResetToken = null;
    if (user) {
      const rawToken = generateToken(16);
      const expiresAt = Date.now() + 15 * 60 * 1000;
      db.prepare(
        `INSERT INTO password_resets (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`
      ).run(user.id, hashToken(rawToken), expiresAt);

      if (config.nodeEnv !== 'production') {
        devResetToken = rawToken;
      }
    }

    return res.json({
      message:
        'If an account exists for that email, a password reset code has been generated.',
      ...(devResetToken ? { resetToken: devResetToken } : {}),
    });
  } catch {
    return res.status(500).json({
      error: 'Could not start password reset. Please try again.',
    });
  }
});

// Auth: Reset password with token
app.post('/api/auth/reset-password', (req, res) => {
  try {
    const token =
      typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!token) {
      return res.status(400).json({ error: 'Please enter the reset code.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({
        error: 'New password must be at least 8 characters long.',
      });
    }

    const db = getDb();
    const resetRow = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at
         FROM password_resets
         WHERE token_hash = ?`
      )
      .get(hashToken(token));

    if (!resetRow || resetRow.used_at || resetRow.expires_at <= Date.now()) {
      return res.status(400).json({
        error: 'This reset code is invalid or has expired.',
      });
    }

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(newPassword),
      resetRow.user_id
    );
    db.prepare(
      "UPDATE password_resets SET used_at = datetime('now') WHERE id = ?"
    ).run(resetRow.id);
    deleteAllUserSessions(resetRow.user_id);
    clearSessionCookie(res);

    return res.json({
      message: 'Password updated successfully. You can now sign in.',
    });
  } catch {
    return res.status(500).json({
      error: 'Could not reset password. Please try again.',
    });
  }
});

// Explore Opportunities: Paginated, searchable, filterable childcare requests
app.get('/api/opportunities', (req, res) => {
  try {
    const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const date = typeof req.query?.date === 'string' ? req.query.date.trim() : '';
    const location =
      typeof req.query?.location === 'string'
        ? req.query.location.trim().toLowerCase()
        : '';
    const status =
      typeof req.query?.status === 'string'
        ? req.query.status.trim().toLowerCase()
        : '';
    const sort =
      typeof req.query?.sort === 'string'
        ? req.query.sort.trim().toLowerCase()
        : 'newest';

    const limit = Math.min(Math.max(Number(req.query?.limit) || 6, 1), 50);
    const offset = Math.max(Number(req.query?.offset) || 0, 0);

    const allowedStatuses = new Set(['pending', 'accepted', 'active', 'completed']);
    const conditions = ['1 = 1'];
    const params = [];

    if (allowedStatuses.has(status)) {
      conditions.push('r.status = ?');
      params.push(status);
    }

    if (date) {
      conditions.push('(r.request_date = ? OR r.date_time LIKE ?)');
      params.push(date, `%${date}%`);
    }

    if (location) {
      conditions.push('LOWER(r.neighbourhood) = ?');
      params.push(location);
    }

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        '(LOWER(r.title) LIKE ? OR LOWER(r.description) LIKE ? OR LOWER(r.neighbourhood) LIKE ? OR LOWER(r.help_type) LIKE ? OR LOWER(r.child_age) LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    let orderBy = 'r.id DESC';
    if (sort === 'date_asc') {
      orderBy = "CASE WHEN r.request_date = '' THEN 1 ELSE 0 END ASC, r.request_date ASC, r.start_time ASC, r.id DESC";
    } else if (sort === 'duration_desc') {
      orderBy = 'r.duration_hours DESC, r.id DESC';
    } else if (sort === 'duration_asc') {
      orderBy = 'r.duration_hours ASC, r.id DESC';
    }

    const db = getDb();
    const whereSql = conditions.join(' AND ');

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM care_requests r WHERE ${whereSql}`)
      .get(...params);
    const total = countRow?.total ?? 0;

    const session = getSessionFromRequest(req);
    const currentUser = session?.user || null;

    const rows = db
      .prepare(
        `SELECT r.id, r.parent_id, r.title, r.description, r.request_date, r.start_time, r.end_time,
                r.num_children, r.child_age, r.date_time, r.duration_hours,
                r.neighbourhood, r.help_type, r.notes, r.status, r.created_at,
                u.full_name AS parent_name,
                u.verified AS parent_verified
         FROM care_requests r
         JOIN users u ON u.id = r.parent_id
         WHERE ${whereSql}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    let offeredIds = new Set();
    if (currentUser?.role === 'caregiver' && rows.length > 0) {
      const offerRows = db
        .prepare('SELECT request_id FROM care_offers WHERE caregiver_id = ?')
        .all(currentUser.id);
      offeredIds = new Set(offerRows.map((o) => o.request_id));
    }

    const opportunities = rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description || '',
      requestDate: row.request_date || '',
      startTime: row.start_time || '',
      endTime: row.end_time || '',
      dateTime: row.date_time,
      durationHours: row.duration_hours,
      numChildren: row.num_children || 1,
      childAge: row.child_age,
      neighbourhood: row.neighbourhood,
      helpType: row.help_type || 'Babysitting',
      notes: row.notes || '',
      status: row.status,
      createdAt: row.created_at,
      parentName: row.parent_name,
      parentVerified: row.parent_verified === 1,
      isOwner: currentUser?.id === row.parent_id,
      alreadyOffered: offeredIds.has(row.id),
    }));

    const locations = db
      .prepare(
        `SELECT DISTINCT neighbourhood
         FROM care_requests
         WHERE TRIM(neighbourhood) != ''
         ORDER BY neighbourhood COLLATE NOCASE ASC`
      )
      .all()
      .map((r) => r.neighbourhood);

    const hasMore = offset + opportunities.length < total;

    return res.json({
      opportunities,
      locations,
      total,
      limit,
      offset,
      hasMore,
      nextOffset: hasMore ? offset + opportunities.length : null,
    });
  } catch {
    return res.status(500).json({
      error: 'Unable to load childcare opportunities right now.',
    });
  }
});

// Public Community Directory (hides private email, phone, and password_hash)
app.get('/api/directory', (req, res) => {
  try {
    const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const role =
      typeof req.query?.role === 'string' ? req.query.role.trim().toLowerCase() : '';
    const neighbourhood =
      typeof req.query?.neighbourhood === 'string'
        ? req.query.neighbourhood.trim().toLowerCase()
        : '';
    const verified =
      typeof req.query?.verified === 'string'
        ? req.query.verified.trim().toLowerCase()
        : '';

    const db = getDb();
    const conditions = ["role IN ('parent', 'caregiver')"];
    const params = [];

    if (role === 'parent' || role === 'caregiver') {
      conditions.push('role = ?');
      params.push(role);
    }

    if (neighbourhood) {
      conditions.push('LOWER(neighbourhood) = ?');
      params.push(neighbourhood);
    }

    if (verified === 'true' || verified === '1') {
      conditions.push('verified = 1');
    } else if (verified === 'false' || verified === '0') {
      conditions.push('verified = 0');
    }

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        '(LOWER(full_name) LIKE ? OR LOWER(neighbourhood) LIKE ? OR LOWER(bio) LIKE ? OR LOWER(skills) LIKE ? OR LOWER(experience) LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const session = getSessionFromRequest(req);
    const currentUserId = session?.user?.id ?? null;

    let connectionMap = new Map();
    if (currentUserId) {
      const connRows = db
        .prepare(
          `SELECT id, requester_id, recipient_id, status
           FROM connections
           WHERE requester_id = ? OR recipient_id = ?`
        )
        .all(currentUserId, currentUserId);

      for (const c of connRows) {
        const otherId = c.requester_id === currentUserId ? c.recipient_id : c.requester_id;
        let state = 'connected';
        if (c.status === 'pending') {
          state = c.requester_id === currentUserId ? 'outgoing_pending' : 'incoming_pending';
        }
        connectionMap.set(otherId, { connectionId: c.id, status: state });
      }
    }

    const members = db
      .prepare(
        `SELECT id, full_name, neighbourhood, role, photo_data,
                bio, experience, skills, availability_text, verified, created_at
         FROM users
         WHERE ${conditions.join(' AND ')}
         ORDER BY verified DESC, id DESC`
      )
      .all(...params)
      .map((row) => ({
        id: row.id,
        fullName: row.full_name,
        neighbourhood: row.neighbourhood,
        role: row.role,
        photo: row.photo_data || null,
        bio: row.bio || '',
        experience: row.experience || '',
        skills: row.skills || '',
        availability: row.availability_text || '',
        verified: row.verified === 1,
        joinedAt: row.created_at,
        isSelf: currentUserId === row.id,
        connection: connectionMap.get(row.id) || { connectionId: null, status: 'none' },
      }));

    const neighbourhoods = db
      .prepare(
        `SELECT DISTINCT neighbourhood
         FROM users
         WHERE role IN ('parent', 'caregiver') AND TRIM(neighbourhood) != ''
         ORDER BY neighbourhood COLLATE NOCASE ASC`
      )
      .all()
      .map((row) => row.neighbourhood);

    return res.json({
      members,
      neighbourhoods,
      total: members.length,
    });
  } catch {
    return res.status(500).json({
      error: 'Unable to load the community directory right now.',
    });
  }
});

// Connections: Manage requests and accepted connections
app.get('/api/connections', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.auth.user.id;

  const rows = db
    .prepare(
      `SELECT c.id, c.requester_id, c.recipient_id, c.status, c.created_at, c.updated_at,
              u.id AS other_id, u.full_name, u.neighbourhood, u.role,
              u.photo_data, u.bio, u.verified
       FROM connections c
       JOIN users u
         ON u.id = CASE WHEN c.requester_id = ? THEN c.recipient_id ELSE c.requester_id END
       WHERE c.requester_id = ? OR c.recipient_id = ?
       ORDER BY c.updated_at DESC, c.id DESC`
    )
    .all(userId, userId, userId);

  const connected = [];
  const incoming = [];
  const outgoing = [];

  for (const row of rows) {
    const entry = {
      connectionId: row.id,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      member: {
        id: row.other_id,
        fullName: row.full_name,
        neighbourhood: row.neighbourhood,
        role: row.role,
        photo: row.photo_data || null,
        bio: row.bio || '',
        verified: row.verified === 1,
      },
    };

    if (row.status === 'accepted') {
      connected.push(entry);
    } else if (row.recipient_id === userId) {
      incoming.push(entry);
    } else {
      outgoing.push(entry);
    }
  }

  return res.json({
    connected,
    incoming,
    outgoing,
    counts: {
      connected: connected.length,
      incoming: incoming.length,
      outgoing: outgoing.length,
    },
  });
});

app.post('/api/connections', requireAuth, (req, res) => {
  try {
    const userId = req.auth.user.id;
    const recipientId = Number(req.body?.recipientId);

    if (!Number.isInteger(recipientId) || recipientId <= 0) {
      return res.status(400).json({ error: 'Invalid member ID.' });
    }
    if (recipientId === userId) {
      return res.status(400).json({
        error: 'You cannot send a connection request to yourself.',
      });
    }

    const db = getDb();
    const recipient = db
      .prepare('SELECT id, full_name FROM users WHERE id = ?')
      .get(recipientId);

    if (!recipient) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const existing = db
      .prepare(
        `SELECT id, requester_id, status
         FROM connections
         WHERE (requester_id = ? AND recipient_id = ?)
            OR (requester_id = ? AND recipient_id = ?)`
      )
      .get(userId, recipientId, recipientId, userId);

    if (existing) {
      const msg =
        existing.status === 'accepted'
          ? 'You are already connected with this member.'
          : existing.requester_id === userId
          ? 'You have already sent a connection request to this member.'
          : 'This member has already sent you a connection request.';
      return res.status(409).json({ error: msg });
    }

    const result = db
      .prepare(
        `INSERT INTO connections (requester_id, recipient_id, status)
         VALUES (?, ?, 'pending')`
      )
      .run(userId, recipientId);

    db.prepare(
      'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)'
    ).run(
      recipientId,
      'New connection request',
      `${req.auth.user.fullName} would like to connect with you.`
    );

    return res.status(201).json({
      message: 'Connection request sent.',
      connection: {
        id: result.lastInsertRowid,
        requesterId: userId,
        recipientId,
        status: 'pending',
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE constraint failed')) {
      return res.status(409).json({
        error: 'A connection or pending request already exists with this member.',
      });
    }
    return res.status(500).json({
      error: 'Could not send connection request right now.',
    });
  }
});

app.post('/api/connections/:id/accept', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const userId = req.auth.user.id;
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid connection ID.' });
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
  if (!row) {
    return res.status(404).json({ error: 'Connection request not found.' });
  }
  if (row.recipient_id !== userId) {
    return res.status(403).json({
      error: 'Only the recipient can accept this connection request.',
    });
  }
  if (row.status !== 'pending') {
    return res.status(409).json({ error: 'This request is already accepted.' });
  }

  db.prepare(
    "UPDATE connections SET status = 'accepted', updated_at = datetime('now') WHERE id = ?"
  ).run(id);

  db.prepare(
    'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)'
  ).run(
    row.requester_id,
    'Connection accepted',
    `${req.auth.user.fullName} accepted your connection request.`
  );

  return res.json({ id, status: 'accepted' });
});

app.post('/api/connections/:id/reject', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const userId = req.auth.user.id;
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid connection ID.' });
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
  if (!row) {
    return res.status(404).json({ error: 'Connection request not found.' });
  }
  if (row.recipient_id !== userId) {
    return res.status(403).json({
      error: 'Only the recipient can reject this connection request.',
    });
  }
  if (row.status !== 'pending') {
    return res.status(400).json({
      error: 'Cannot reject an already accepted connection. Remove it instead.',
    });
  }

  db.prepare('DELETE FROM connections WHERE id = ?').run(id);
  return res.json({ id, status: 'rejected' });
});

app.delete('/api/connections/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const userId = req.auth.user.id;
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid connection ID.' });
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
  if (!row) {
    return res.status(404).json({ error: 'Connection not found.' });
  }
  if (row.requester_id !== userId && row.recipient_id !== userId) {
    return res.status(403).json({
      error: 'You do not have permission to modify this connection.',
    });
  }
  if (row.status === 'pending' && row.requester_id !== userId) {
    return res.status(403).json({
      error: 'Use Reject to decline an incoming pending request.',
    });
  }

  db.prepare('DELETE FROM connections WHERE id = ?').run(id);
  return res.json({
    id,
    action: row.status === 'pending' ? 'cancelled' : 'removed',
  });
});

// Profile: View and update signed-in user's profile
app.get('/api/profile', requireAuth, (req, res) => {
  return res.json({ user: req.auth.user });
});

app.put('/api/profile', requireAuth, (req, res) => {
  try {
    const body = req.body || {};
    const fields = {};
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const allowedPhotoPrefixes = [
      'data:image/png;base64,',
      'data:image/jpeg;base64,',
      'data:image/webp;base64,',
    ];

    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const neighbourhood =
      typeof body.neighbourhood === 'string' ? body.neighbourhood.trim() : '';
    const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
    const experience =
      typeof body.experience === 'string' ? body.experience.trim() : '';
    const skills = typeof body.skills === 'string' ? body.skills.trim() : '';
    const availability =
      typeof body.availability === 'string' ? body.availability.trim() : '';
    const photo = typeof body.photo === 'string' ? body.photo.trim() : '';

    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword =
      typeof body.newPassword === 'string' ? body.newPassword : '';

    if (fullName.length < 2) {
      fields.fullName = 'Please enter your full name (at least 2 characters).';
    }
    if (!email || !emailRe.test(email)) {
      fields.email = 'Please enter a valid email address.';
    }
    const digits = phone.replace(/\D/g, '');
    if (!phone || digits.length < 7 || digits.length > 15) {
      fields.phone = 'Please enter a valid phone number (7–15 digits).';
    }
    if (neighbourhood.length < 2) {
      fields.neighbourhood = 'Please enter your neighbourhood.';
    }

    let safePhoto = null;
    if (photo) {
      const validType = allowedPhotoPrefixes.some((p) => photo.startsWith(p));
      if (!validType) {
        fields.photo = 'Photo must be a PNG, JPEG, or WebP image.';
      } else if (photo.length > 2_800_000) {
        fields.photo = 'Photo is too large. Please choose an image under 2 MB.';
      } else {
        safePhoto = photo;
      }
    }

    const db = getDb();
    const userId = req.auth.user.id;
    const currentRow = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId);

    if (!currentRow) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    if (email && email !== currentRow.email.toLowerCase()) {
      const duplicate = db
        .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
        .get(email, userId);
      if (duplicate) {
        fields.email = 'This email address is already registered by another user.';
      }
    }

    let nextPasswordHash = currentRow.password_hash;
    if (newPassword || currentPassword) {
      if (!currentPassword) {
        fields.currentPassword =
          'Enter your current password to set a new one.';
      } else if (!verifyPassword(currentPassword, currentRow.password_hash)) {
        fields.currentPassword = 'Current password is incorrect.';
      }
      if (newPassword.length < 8) {
        fields.newPassword = 'New password must be at least 8 characters long.';
      } else if (!fields.currentPassword) {
        nextPasswordHash = hashPassword(newPassword);
      }
    }

    if (Object.keys(fields).length > 0) {
      const status = fields.email?.includes('already registered') ? 409 : 400;
      return res.status(status).json({
        error: 'Please fix the highlighted fields and try again.',
        fields,
      });
    }

    db.prepare(
      `UPDATE users
       SET full_name = ?,
           email = ?,
           phone = ?,
           neighbourhood = ?,
           photo_data = ?,
           bio = ?,
           experience = ?,
           skills = ?,
           availability_text = ?,
           password_hash = ?
       WHERE id = ?`
    ).run(
      fullName,
      email,
      phone,
      neighbourhood,
      safePhoto,
      bio,
      experience,
      skills,
      availability,
      nextPasswordHash,
      userId
    );

    const updated = db
      .prepare(
        `SELECT id, full_name, email, phone, neighbourhood, role,
                photo_data, bio, experience, skills, availability_text, created_at
         FROM users WHERE id = ?`
      )
      .get(userId);

    return res.json({
      message: 'Profile updated successfully.',
      passwordChanged: nextPasswordHash !== currentRow.password_hash,
      user: serializeUser(updated),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE constraint failed')) {
      return res.status(409).json({
        error: 'This email address is already registered.',
        fields: { email: 'This email address is already in use.' },
      });
    }
    return res.status(500).json({
      error: 'Could not update your profile. Please try again.',
    });
  }
});

// Protected role-specific dashboards
app.get('/api/dashboard/parent', requireAuth, requireRole('parent'), (req, res) => {
  const db = getDb();
  const userId = req.auth.user.id;

  const counts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS accepted,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed
       FROM care_requests
       WHERE parent_id = ?`
    )
    .get(userId);

  const requests = db
    .prepare(
      `SELECT id, title, description, request_date, start_time, end_time,
              num_children, child_age, date_time, duration_hours,
              neighbourhood, help_type, notes, status, created_at, updated_at
       FROM care_requests
       WHERE parent_id = ?
       ORDER BY id DESC`
    )
    .all(userId);

  const offers = db
    .prepare(
      `SELECT o.id, o.request_id, o.caregiver_name, o.message, o.status, o.created_at,
              r.title AS request_title, r.date_time AS request_date_time
       FROM care_offers o
       JOIN care_requests r ON r.id = o.request_id
       WHERE r.parent_id = ? AND o.status = 'pending'
       ORDER BY o.id DESC`
    )
    .all(userId);

  const updates = db
    .prepare(
      `SELECT id, summary, created_at
       FROM activity_updates
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 10`
    )
    .all(userId);

  const notifications = db
    .prepare(
      `SELECT id, title, message, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 15`
    )
    .all(userId)
    .map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      isRead: n.is_read === 1,
      createdAt: n.created_at,
    }));

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  res.json({
    role: 'parent',
    user: req.auth.user,
    stats: {
      total: counts?.total ?? 0,
      pending: counts?.pending ?? 0,
      accepted: counts?.accepted ?? 0,
      active: counts?.active ?? 0,
      completed: counts?.completed ?? 0,
    },
    requests,
    offers,
    updates,
    notifications,
    unreadCount,
    message: `Welcome back, ${req.auth.user.fullName}.`,
  });
});

// Shared validator for creating/editing a childcare request
function validateCareRequestBody(body = {}, defaultNeighbourhood = '') {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description =
    typeof body.description === 'string' ? body.description.trim() : '';
  const requestDate =
    typeof body.requestDate === 'string' ? body.requestDate.trim() : '';
  const startTime =
    typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
  const childAge =
    typeof body.childAge === 'string'
      ? body.childAge.trim()
      : typeof body.ageRange === 'string'
      ? body.ageRange.trim()
      : '';
  const neighbourhood =
    typeof body.neighbourhood === 'string'
      ? body.neighbourhood.trim()
      : defaultNeighbourhood;
  const helpType =
    typeof body.helpType === 'string' && body.helpType.trim()
      ? body.helpType.trim()
      : 'Babysitting';
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  const numChildren =
    body.numChildren !== undefined && body.numChildren !== ''
      ? Number(body.numChildren)
      : 1;

  const fields = {};
  if (title.length < 3) {
    fields.title = 'Please enter a title (at least 3 characters).';
  }
  if (!childAge) {
    fields.childAge = 'Please specify the age range.';
  }
  if (!neighbourhood) {
    fields.neighbourhood = 'Please enter the neighbourhood.';
  }
  if (!Number.isInteger(numChildren) || numChildren < 1 || numChildren > 10) {
    fields.numChildren = 'Number of children must be between 1 and 10.';
  }

  let dateTime = typeof body.dateTime === 'string' ? body.dateTime.trim() : '';
  let durationHours = Number(body.durationHours);

  if (requestDate || startTime || endTime) {
    if (!requestDate) fields.requestDate = 'Please select a date.';
    if (!startTime) fields.startTime = 'Please select a start time.';
    if (!endTime) fields.endTime = 'Please select an end time.';
    if (startTime && endTime) {
      const [sh, sm] = startTime.split(':').map(Number);
      const [eh, em] = endTime.split(':').map(Number);
      const diffMins = eh * 60 + em - (sh * 60 + sm);
      if (!Number.isFinite(diffMins) || diffMins <= 0) {
        fields.endTime = 'End time must be after start time.';
      } else {
        durationHours = Math.round((diffMins / 60) * 10) / 10;
      }
    }
    if (requestDate && startTime && endTime) {
      dateTime = `${requestDate} · ${startTime}–${endTime}`;
    }
  } else {
    if (!dateTime) {
      fields.dateTime = 'Please provide a date and time.';
    }
    if (!Number.isFinite(durationHours) || durationHours <= 0 || durationHours > 24) {
      fields.durationHours = 'Duration must be between 0.5 and 24 hours.';
    }
  }

  return {
    valid: Object.keys(fields).length === 0,
    fields,
    data: {
      title,
      description,
      requestDate,
      startTime,
      endTime,
      numChildren,
      childAge,
      dateTime,
      durationHours: Number.isFinite(durationHours) && durationHours > 0 ? durationHours : 2,
      neighbourhood,
      helpType,
      notes,
    },
  };
}

// Parent: Post a new childcare exchange request
app.post('/api/requests', requireAuth, requireRole('parent'), (req, res) => {
  try {
    const validation = validateCareRequestBody(
      req.body,
      req.auth.user.neighbourhood
    );
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Please fix the highlighted fields and try again.',
        fields: validation.fields,
      });
    }

    const d = validation.data;
    const db = getDb();
    const userId = req.auth.user.id;
    const result = db
      .prepare(
        `INSERT INTO care_requests (
           parent_id, title, description, request_date, start_time, end_time,
           num_children, child_age, date_time, duration_hours,
           neighbourhood, help_type, notes, status
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
      )
      .run(
        userId,
        d.title,
        d.description,
        d.requestDate,
        d.startTime,
        d.endTime,
        d.numChildren,
        d.childAge,
        d.dateTime,
        d.durationHours,
        d.neighbourhood,
        d.helpType,
        d.notes
      );

    db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
      userId,
      `Posted new childcare request: "${d.title}"`
    );

    db.prepare(
      'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)'
    ).run(
      userId,
      'Request published',
      `Your request "${d.title}" is now pending and visible to local caregivers.`
    );

    const created = db
      .prepare('SELECT * FROM care_requests WHERE id = ?')
      .get(result.lastInsertRowid);

    return res.status(201).json({
      message: 'Childcare request posted.',
      request: created,
    });
  } catch {
    return res.status(500).json({
      error: 'Could not post childcare request. Please try again.',
    });
  }
});

// Full Request Details (public summary + role-aware offers & actions)
app.get('/api/requests/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid request ID.' });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT r.id, r.parent_id, r.title, r.description, r.request_date, r.start_time, r.end_time,
              r.num_children, r.child_age, r.date_time, r.duration_hours,
              r.neighbourhood, r.help_type, r.notes, r.status, r.created_at, r.updated_at,
              u.full_name AS parent_name,
              u.neighbourhood AS parent_neighbourhood,
              u.photo_data AS parent_photo,
              u.bio AS parent_bio,
              u.verified AS parent_verified
       FROM care_requests r
       JOIN users u ON u.id = r.parent_id
       WHERE r.id = ?`
    )
    .get(id);

  if (!row) {
    return res.status(404).json({ error: 'Childcare request not found.' });
  }

  const session = getSessionFromRequest(req);
  const currentUser = session?.user || null;
  const isOwner = currentUser?.id === row.parent_id;
  const isCaregiver = currentUser?.role === 'caregiver';

  let offers = [];
  let myOffer = null;

  if (isOwner) {
    offers = db
      .prepare(
        `SELECT id, caregiver_id, caregiver_name, message, status, created_at
         FROM care_offers
         WHERE request_id = ?
         ORDER BY id DESC`
      )
      .all(id);
  } else if (isCaregiver) {
    myOffer =
      db
        .prepare(
          `SELECT id, message, status, created_at
           FROM care_offers
           WHERE request_id = ? AND caregiver_id = ?`
        )
        .get(id, currentUser.id) || null;
  }

  return res.json({
    request: {
      id: row.id,
      title: row.title,
      description: row.description || '',
      request_date: row.request_date || '',
      start_time: row.start_time || '',
      end_time: row.end_time || '',
      date_time: row.date_time,
      duration_hours: row.duration_hours,
      num_children: row.num_children || 1,
      child_age: row.child_age,
      neighbourhood: row.neighbourhood,
      help_type: row.help_type || 'Babysitting',
      notes: row.notes || '',
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
    parent: {
      fullName: row.parent_name,
      neighbourhood: row.parent_neighbourhood,
      photo: row.parent_photo || null,
      bio: row.parent_bio || '',
      verified: row.parent_verified === 1,
    },
    viewer: {
      role: currentUser?.role || 'guest',
      isOwner,
      canRespond: isCaregiver && row.status === 'pending' && !myOffer,
    },
    offers,
    myOffer,
  });
});

// Parent: Edit their own childcare request
app.put('/api/requests/:id', requireAuth, requireRole('parent'), (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid request ID.' });
    }

    const db = getDb();
    const userId = req.auth.user.id;
    const existing = db
      .prepare('SELECT id, title FROM care_requests WHERE id = ? AND parent_id = ?')
      .get(id, userId);

    if (!existing) {
      return res.status(404).json({
        error: 'Childcare request not found or you do not own it.',
      });
    }

    const validation = validateCareRequestBody(
      req.body,
      req.auth.user.neighbourhood
    );
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Please fix the highlighted fields and try again.',
        fields: validation.fields,
      });
    }

    const d = validation.data;
    db.prepare(
      `UPDATE care_requests
       SET title = ?, description = ?, request_date = ?, start_time = ?, end_time = ?,
           num_children = ?, child_age = ?, date_time = ?, duration_hours = ?,
           neighbourhood = ?, help_type = ?, notes = ?, updated_at = datetime('now')
       WHERE id = ? AND parent_id = ?`
    ).run(
      d.title,
      d.description,
      d.requestDate,
      d.startTime,
      d.endTime,
      d.numChildren,
      d.childAge,
      d.dateTime,
      d.durationHours,
      d.neighbourhood,
      d.helpType,
      d.notes,
      id,
      userId
    );

    db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
      userId,
      `Updated childcare request: "${d.title}"`
    );

    const updated = db
      .prepare('SELECT * FROM care_requests WHERE id = ?')
      .get(id);

    return res.json({
      message: 'Childcare request updated.',
      request: updated,
    });
  } catch {
    return res.status(500).json({
      error: 'Could not update childcare request.',
    });
  }
});

// Parent: Delete their own childcare request
app.delete('/api/requests/:id', requireAuth, requireRole('parent'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid request ID.' });
  }

  const db = getDb();
  const userId = req.auth.user.id;
  const existing = db
    .prepare('SELECT id, title FROM care_requests WHERE id = ? AND parent_id = ?')
    .get(id, userId);

  if (!existing) {
    return res.status(404).json({
      error: 'Childcare request not found or you do not own it.',
    });
  }

  db.prepare('DELETE FROM care_requests WHERE id = ? AND parent_id = ?').run(
    id,
    userId
  );

  db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
    userId,
    `Deleted childcare request: "${existing.title}"`
  );

  return res.json({ deleted: true, id });
});

// Parent: Update exchange status (e.g. accepted -> active -> completed)
app.patch(
  '/api/requests/:id/status',
  requireAuth,
  requireRole('parent'),
  (req, res) => {
    const id = Number(req.params.id);
    const nextStatus =
      typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const allowed = new Set(['pending', 'accepted', 'active', 'completed']);

    if (!Number.isInteger(id) || id <= 0 || !allowed.has(nextStatus)) {
      return res.status(400).json({ error: 'Invalid request ID or status.' });
    }

    const db = getDb();
    const userId = req.auth.user.id;
    const existing = db
      .prepare('SELECT id, title, status FROM care_requests WHERE id = ? AND parent_id = ?')
      .get(id, userId);

    if (!existing) {
      return res.status(404).json({ error: 'Childcare request not found.' });
    }

    db.prepare(
      "UPDATE care_requests SET status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextStatus, id);

    db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
      userId,
      `Moved "${existing.title}" from ${existing.status} to ${nextStatus}.`
    );

    return res.json({ id, status: nextStatus });
  }
);

// Parent: Accept or decline a caregiver's offer
app.post(
  '/api/offers/:id/respond',
  requireAuth,
  requireRole('parent'),
  (req, res) => {
    const offerId = Number(req.params.id);
    const decision =
      typeof req.body?.decision === 'string'
        ? req.body.decision.trim().toLowerCase()
        : '';

    if (!Number.isInteger(offerId) || !['accept', 'decline'].includes(decision)) {
      return res.status(400).json({ error: 'Invalid offer ID or decision.' });
    }

    const db = getDb();
    const userId = req.auth.user.id;
    const offer = db
      .prepare(
        `SELECT o.id, o.request_id, o.caregiver_name, o.status, r.title AS request_title, r.parent_id
         FROM care_offers o
         JOIN care_requests r ON r.id = o.request_id
         WHERE o.id = ? AND r.parent_id = ?`
      )
      .get(offerId, userId);

    if (!offer) {
      return res.status(404).json({ error: 'Offer not found.' });
    }

    if (decision === 'accept') {
      db.prepare("UPDATE care_offers SET status = 'accepted' WHERE id = ?").run(
        offerId
      );
      db.prepare(
        "UPDATE care_offers SET status = 'declined' WHERE request_id = ? AND id != ? AND status = 'pending'"
      ).run(offer.request_id, offerId);
      db.prepare(
        "UPDATE care_requests SET status = 'accepted', updated_at = datetime('now') WHERE id = ?"
      ).run(offer.request_id);
      db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
        userId,
        `Accepted offer from ${offer.caregiver_name} for "${offer.request_title}".`
      );
      db.prepare(
        'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)'
      ).run(
        userId,
        'Offer accepted',
        `${offer.caregiver_name} is now confirmed for "${offer.request_title}".`
      );
    } else {
      db.prepare("UPDATE care_offers SET status = 'declined' WHERE id = ?").run(
        offerId
      );
      db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
        userId,
        `Declined offer from ${offer.caregiver_name} for "${offer.request_title}".`
      );
    }

    return res.json({
      offerId,
      decision: decision === 'accept' ? 'accepted' : 'declined',
    });
  }
);

// Notifications: Mark all as read for the signed-in user
app.patch('/api/notifications/read-all', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(
    req.auth.user.id
  );
  return res.json({ updated: true });
});

app.get(
  '/api/dashboard/caregiver',
  requireAuth,
  requireRole('caregiver'),
  (req, res) => {
    const db = getDb();
    const caregiverId = req.auth.user.id;

    const myOffers = db
      .prepare(
        `SELECT o.id, o.request_id, o.message, o.status AS offer_status, o.created_at,
                r.title AS request_title, r.date_time, r.duration_hours,
                r.neighbourhood, r.child_age, r.status AS request_status,
                u.full_name AS parent_name
         FROM care_offers o
         JOIN care_requests r ON r.id = o.request_id
         JOIN users u ON u.id = r.parent_id
         WHERE o.caregiver_id = ?
         ORDER BY o.id DESC`
      )
      .all(caregiverId);

    const openRequests = db
      .prepare(
        `SELECT r.id, r.title, r.child_age, r.date_time, r.duration_hours,
                r.neighbourhood, r.notes, r.created_at, u.full_name AS parent_name
         FROM care_requests r
         JOIN users u ON u.id = r.parent_id
         WHERE r.status = 'pending'
           AND NOT EXISTS (
             SELECT 1 FROM care_offers o
             WHERE o.request_id = r.id AND o.caregiver_id = ?
           )
         ORDER BY r.id DESC`
      )
      .all(caregiverId);

    const availability = db
      .prepare(
        `SELECT id, day_date, time_slot, neighbourhood, notes, created_at
         FROM caregiver_availability
         WHERE caregiver_id = ?
         ORDER BY id DESC`
      )
      .all(caregiverId);

    const updates = db
      .prepare(
        `SELECT id, summary, created_at
         FROM activity_updates
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 10`
      )
      .all(caregiverId);

    const totalOffers = myOffers.length;
    const pendingReplies = myOffers.filter(
      (o) => o.offer_status === 'pending'
    ).length;
    const active = myOffers.filter(
      (o) =>
        o.offer_status === 'accepted' &&
        (o.request_status === 'accepted' || o.request_status === 'active')
    ).length;
    const completed = myOffers.filter(
      (o) => o.offer_status === 'accepted' && o.request_status === 'completed'
    ).length;

    const calendar = [
      ...myOffers
        .filter(
          (o) =>
            o.offer_status === 'accepted' &&
            (o.request_status === 'accepted' || o.request_status === 'active')
        )
        .map((o) => ({
          id: `exchange-${o.id}`,
          kind: 'exchange',
          title: o.request_title,
          when: o.date_time,
          detail: `${o.parent_name} · ${o.duration_hours}h · ${o.neighbourhood}`,
          status: o.request_status,
        })),
      ...availability.map((a) => ({
        id: `avail-${a.id}`,
        availabilityId: a.id,
        kind: 'availability',
        title: `Available (${a.time_slot})`,
        when: a.day_date,
        detail: a.notes ? `${a.neighbourhood} · ${a.notes}` : a.neighbourhood,
        status: 'open',
      })),
    ];

    res.json({
      role: 'caregiver',
      user: req.auth.user,
      stats: {
        totalOffers,
        openRequests: openRequests.length,
        pendingReplies,
        active,
        completed,
      },
      openRequests,
      myOffers,
      availability,
      calendar,
      updates,
      message: `Welcome back, ${req.auth.user.fullName}.`,
    });
  }
);

// Caregiver: Send an offer on an open parent request
app.post(
  '/api/requests/:id/offers',
  requireAuth,
  requireRole('caregiver'),
  (req, res) => {
    try {
      const requestId = Number(req.params.id);
      const message =
        typeof req.body?.message === 'string' ? req.body.message.trim() : '';

      if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({ error: 'Invalid request ID.' });
      }
      if (message.length < 5) {
        return res.status(400).json({
          error: 'Please write a short message (at least 5 characters) to the parent.',
          fields: { message: 'Please write at least 5 characters.' },
        });
      }

      const db = getDb();
      const request = db
        .prepare(
          'SELECT id, parent_id, title, status FROM care_requests WHERE id = ?'
        )
        .get(requestId);

      if (!request || request.status !== 'pending') {
        return res.status(404).json({
          error: 'This request is no longer open for offers.',
        });
      }

      const caregiverId = req.auth.user.id;
      const existing = db
        .prepare(
          'SELECT id FROM care_offers WHERE request_id = ? AND caregiver_id = ?'
        )
        .get(requestId, caregiverId);

      if (existing) {
        return res.status(409).json({
          error: 'You have already sent an offer for this request.',
        });
      }

      const result = db
        .prepare(
          `INSERT INTO care_offers (request_id, caregiver_id, caregiver_name, message, status)
           VALUES (?, ?, ?, ?, 'pending')`
        )
        .run(requestId, caregiverId, req.auth.user.fullName, message);

      db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
        caregiverId,
        `Sent an offer for "${request.title}".`
      );

      db.prepare(
        'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)'
      ).run(
        request.parent_id,
        'New caregiver offer',
        `${req.auth.user.fullName} offered to help with "${request.title}".`
      );

      return res.status(201).json({
        message: 'Offer sent to the parent.',
        offerId: result.lastInsertRowid,
      });
    } catch {
      return res.status(500).json({
        error: 'Could not send offer right now. Please try again.',
      });
    }
  }
);

// Caregiver: Share an availability slot
app.post(
  '/api/availability',
  requireAuth,
  requireRole('caregiver'),
  (req, res) => {
    try {
      const dayDate =
        typeof req.body?.dayDate === 'string' ? req.body.dayDate.trim() : '';
      const timeSlot =
        typeof req.body?.timeSlot === 'string' ? req.body.timeSlot.trim() : '';
      const neighbourhood =
        typeof req.body?.neighbourhood === 'string'
          ? req.body.neighbourhood.trim()
          : req.auth.user.neighbourhood;
      const notes =
        typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

      const fields = {};
      if (!dayDate) fields.dayDate = 'Please enter a date or day.';
      if (!timeSlot) fields.timeSlot = 'Please enter a time slot.';
      if (!neighbourhood) fields.neighbourhood = 'Please enter a neighbourhood.';

      if (Object.keys(fields).length > 0) {
        return res.status(400).json({
          error: 'Please fix the highlighted fields and try again.',
          fields,
        });
      }

      const db = getDb();
      const caregiverId = req.auth.user.id;
      const result = db
        .prepare(
          `INSERT INTO caregiver_availability (caregiver_id, day_date, time_slot, neighbourhood, notes)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(caregiverId, dayDate, timeSlot, neighbourhood, notes);

      db.prepare('INSERT INTO activity_updates (user_id, summary) VALUES (?, ?)').run(
        caregiverId,
        `Shared availability for ${dayDate} (${timeSlot}).`
      );

      const created = db
        .prepare('SELECT * FROM caregiver_availability WHERE id = ?')
        .get(result.lastInsertRowid);

      return res.status(201).json({
        message: 'Availability shared.',
        availability: created,
      });
    } catch {
      return res.status(500).json({
        error: 'Could not save availability. Please try again.',
      });
    }
  }
);

// Caregiver: Remove one of their shared availability slots
app.delete(
  '/api/availability/:id',
  requireAuth,
  requireRole('caregiver'),
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid availability ID.' });
    }

    const db = getDb();
    const result = db
      .prepare(
        'DELETE FROM caregiver_availability WHERE id = ? AND caregiver_id = ?'
      )
      .run(id, req.auth.user.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Availability slot not found.' });
    }

    return res.json({ deleted: true, id });
  }
);

app.get('/api/dashboard/admin', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const counts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN role = 'parent' THEN 1 ELSE 0 END) AS parents,
         SUM(CASE WHEN role = 'caregiver' THEN 1 ELSE 0 END) AS caregivers,
         SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins
       FROM users`
    )
    .get();

  const recentUsers = db
    .prepare(
      `SELECT id, full_name, email, phone, neighbourhood, role, created_at
       FROM users ORDER BY id DESC LIMIT 20`
    )
    .all()
    .map(serializeUser);

  res.json({
    role: 'admin',
    user: req.auth.user,
    stats: {
      totalUsers: counts?.total ?? 0,
      parents: counts?.parents ?? 0,
      caregivers: counts?.caregivers ?? 0,
      admins: counts?.admins ?? 0,
    },
    users: recentUsers,
    message: `Welcome to the Administrator console, ${req.auth.user.fullName}.`,
  });
});

// Mount extended platform routes (caregiver offers, messaging, calendar, reviews, safety, admin)
registerExtendedRoutes(app);

// Sample CRUD routes backed by SQLite
app.get('/api/items', (_req, res) => {
  try {
    const db = getDb();
    const items = db
      .prepare('SELECT id, title, created_at FROM items ORDER BY id DESC')
      .all();
    res.json({ items });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch items',
    });
  }
});

app.post('/api/items', (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ error: 'title is required' });
    }

    const db = getDb();
    const result = db.prepare('INSERT INTO items (title) VALUES (?)').run(title);
    const created = db
      .prepare('SELECT id, title, created_at FROM items WHERE id = ?')
      .get(result.lastInsertRowid);

    res.status(201).json({ item: created });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to create item',
    });
  }
});

app.delete('/api/items/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid item id' });
    }

    const db = getDb();
    const result = db.prepare('DELETE FROM items WHERE id = ?').run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    res.json({ deleted: true, id });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete item',
    });
  }
});

const server = app.listen(config.port, () => {
  console.log(`Server running at http://localhost:${config.port}`);
  console.log(`Allowing client origin: ${config.clientOrigin}`);
  console.log(`SQLite database: ${config.databasePath}`);
});

function shutdown() {
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
