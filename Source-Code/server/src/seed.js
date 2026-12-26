import { getDb, closeDb } from './db.js';
import { hashPassword } from './auth.js';

function seed() {
  const db = getDb();

  const existing = db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE email = 'ananya.sharma@careconnect.local'")
    .get();
  if ((existing?.count ?? 0) > 0) {
    console.log('Sample data already seeded. Skipping duplicate inserts.');
    closeDb();
    return;
  }

  const demoPassword = hashPassword('Care!2026');

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users
      (full_name, email, phone, password_hash, neighbourhood, role, bio, experience, skills, availability_text, verified)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(
    'Ananya Sharma',
    'ananya.sharma@careconnect.local',
    '+91 98765 11101',
    demoPassword,
    'Greenview Park',
    'parent',
    'Working mom of two who loves coordinating weekend playdates and school pickups with nearby families.',
    'Parent of ages 5 & 8',
    'Meal prep, Homework help, Board games',
    'Weekday evenings & Saturday mornings',
    1
  );
  insertUser.run(
    'Rohan Kulkarni',
    'rohan.k@careconnect.local',
    '+91 98765 11102',
    demoPassword,
    'Oakwood Heights',
    'parent',
    'Software engineer and dad looking for trusted after-school reading support.',
    'Parent of age 6',
    'Reading, Science projects',
    'Tue/Thu evenings',
    1
  );
  insertUser.run(
    'Priya Nair',
    'priya.nair@careconnect.local',
    '+91 98765 22201',
    demoPassword,
    'Greenview Park',
    'caregiver',
    'Early childhood educator with 6 years of experience creating calm, playful learning routines.',
    '6 years (ages 2–10)',
    'First Aid, Storytelling, Art & Craft, Homework Help',
    'Mon–Fri afternoons, Weekends',
    1
  );
  insertUser.run(
    'David Mathew',
    'david.m@careconnect.local',
    '+91 98765 22202',
    demoPassword,
    'Oakwood Heights',
    'caregiver',
    'Patient tutor and sports mentor supporting elementary-school kids with homework and outdoor games.',
    '4 years (ages 5–12)',
    'Math tutoring, Outdoor play, School pickup',
    'Weekdays after 4 PM, Sundays',
    1
  );
  insertUser.run(
    'Meera Iyer',
    'meera.iyer@careconnect.local',
    '+91 98765 22203',
    demoPassword,
    'Civic Center',
    'caregiver',
    'Friendly college student studying psychology and eager to help local families.',
    '2 years (ages 3–8)',
    'Music, Drawing, Meal prep',
    'Weekends',
    0
  );

  const getUserId = (email) =>
    db.prepare('SELECT id FROM users WHERE email = ?').get(email)?.id;

  const ananyaId = getUserId('ananya.sharma@careconnect.local');
  const rohanId = getUserId('rohan.k@careconnect.local');
  const priyaId = getUserId('priya.nair@careconnect.local');
  const davidId = getUserId('david.m@careconnect.local');
  const meeraId = getUserId('meera.iyer@careconnect.local');

  // Accepted connections so messaging works out of the box
  db.prepare(
    `INSERT OR IGNORE INTO connections (requester_id, recipient_id, status)
     VALUES (?, ?, 'accepted')`
  ).run(ananyaId, priyaId);
  db.prepare(
    `INSERT OR IGNORE INTO connections (requester_id, recipient_id, status)
     VALUES (?, ?, 'accepted')`
  ).run(rohanId, davidId);

  // Sample childcare requests across lifecycle stages
  const req1 = db
    .prepare(
      `INSERT INTO care_requests
         (parent_id, title, description, request_date, start_time, end_time, num_children, child_age, date_time, duration_hours, neighbourhood, help_type, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      ananyaId,
      'After-School Homework & Snack Help',
      'Looking for someone kind to help with grade-3 reading and a light snack before I get home.',
      '2026-12-28',
      '16:00',
      '18:30',
      2,
      '5–8 years',
      '2026-12-28 · 16:00–18:30',
      2.5,
      'Greenview Park',
      'Homework Help',
      'No peanuts please; friendly golden retriever at home.',
      'pending'
    ).lastInsertRowid;

  const req2 = db
    .prepare(
      `INSERT INTO care_requests
         (parent_id, title, description, request_date, start_time, end_time, num_children, child_age, date_time, duration_hours, neighbourhood, help_type, notes, status, accepted_at, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', datetime('now', '-3 days'), datetime('now', '-2 days'), datetime('now', '-1 day'))`
    )
    .run(
      rohanId,
      'Weekend Board Games & Reading',
      'Fun afternoon session with puzzles and storybooks.',
      '2026-12-22',
      '14:00',
      '17:00',
      1,
      '6 years',
      '2026-12-22 · 14:00–17:00',
      3,
      'Oakwood Heights',
      'Playtime & Activities',
      'Bedtime routine not needed.',
    ).lastInsertRowid;

  // Accepted offer on completed exchange + pending offer on open exchange
  db.prepare(
    `INSERT INTO care_offers (request_id, caregiver_id, caregiver_name, message, status)
     VALUES (?, ?, ?, ?, 'accepted')`
  ).run(req2, davidId, 'David Mathew', 'I would love to bring chess and storybooks!');

  db.prepare(
    `INSERT INTO care_offers (request_id, caregiver_id, caregiver_name, message, status)
     VALUES (?, ?, ?, ?, 'pending')`
  ).run(req1, priyaId, 'Priya Nair', 'I live right around the corner and am free Monday afternoon.');

  // Sample caregiver review on completed exchange
  db.prepare(
    `INSERT OR IGNORE INTO reviews (request_id, reviewer_id, reviewee_id, rating, comment)
     VALUES (?, ?, ?, 5, ?)`
  ).run(req2, rohanId, davidId, 'Punctual, creative, and our son loved the reading session!');

  // Sample Explore Caregivers help offers
  const insertHelpOffer = db.prepare(`
    INSERT INTO caregiver_help_offers
      (caregiver_id, title, offer_date, start_time, end_time, neighbourhood, experience, skills, preferred_ages, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertHelpOffer.run(
    priyaId,
    'Weekday Afternoon Homework & Art Care',
    '2026-12-29',
    '15:30',
    '19:00',
    'Greenview Park',
    '6 years certified early educator',
    'First Aid, Reading, Drawing',
    '2–10 years',
    'Happy to bring craft supplies and help with light dinner prep.'
  );
  insertHelpOffer.run(
    davidId,
    'Weekend Sports & Math Tutoring',
    '2026-12-27',
    '10:00',
    '14:00',
    'Oakwood Heights',
    '4 years tutoring and coaching',
    'Math, Science, Outdoor games',
    '5–12 years',
    'Comfortable with school pickups and park supervision.'
  );
  insertHelpOffer.run(
    meeraId,
    'Cozy Weekend Babysitting',
    '2026-12-28',
    '13:00',
    '17:00',
    'Civic Center',
    '2 years neighbourhood babysitting',
    'Music, Storytelling, Crafts',
    '3–8 years',
    'Flexible on hours; non-smoker.'
  );

  // Sample structured availability calendar slots
  db.prepare(
    `INSERT INTO caregiver_availability (caregiver_id, day_date, start_time, end_time, time_slot, neighbourhood, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(priyaId, '2026-12-29', '15:30', '19:00', '15:30 – 19:00', 'Greenview Park', 'After-school care');
  db.prepare(
    `INSERT INTO caregiver_availability (caregiver_id, day_date, start_time, end_time, time_slot, neighbourhood, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(davidId, '2026-12-27', '10:00', '14:00', '10:00 – 14:00', 'Oakwood Heights', 'Weekend availability');

  // Sample private messages
  db.prepare(
    `INSERT INTO messages (sender_id, recipient_id, body, is_read)
     VALUES (?, ?, ?, 1)`
  ).run(ananyaId, priyaId, 'Hi Priya! Thanks so much for connecting with us.');
  db.prepare(
    `INSERT INTO messages (sender_id, recipient_id, body, is_read)
     VALUES (?, ?, ?, 0)`
  ).run(priyaId, ananyaId, 'Happy to connect, Ananya! Let me know if Monday afternoon still works.');

  // Sample notifications
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, is_read)
     VALUES (?, ?, ?, 0)`
  ).run(ananyaId, 'New caregiver offer', 'Priya Nair offered to help with "After-School Homework & Snack Help".');
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, is_read)
     VALUES (?, ?, ?, 0)`
  ).run(ananyaId, 'New message', 'Priya Nair: Happy to connect, Ananya!');

  console.log('Realistic CareConnect sample data seeded successfully!');
  console.log('Demo logins (password: Care!2026):');
  console.log('  Parent:    ananya.sharma@careconnect.local');
  console.log('  Caregiver: priya.nair@careconnect.local');
  console.log('  Admin:     admin@careconnect.org / Admin!2026');
  closeDb();
}

seed();
