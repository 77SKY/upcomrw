const crypto = require('crypto');
const external = require('./lib/external');

const ASSESSMENT_BANK = {
  Mathematics: [
    { q: 'What is 7 + 8?', options: ['13', '15', '16', '17'], answer: 1 },
    { q: 'Solve: 3x = 21', options: ['x = 6', 'x = 7', 'x = 8', 'x = 9'], answer: 1 },
    { q: 'What is 25% of 200?', options: ['25', '40', '50', '75'], answer: 2 },
    { q: 'Area of a rectangle 6cm by 4cm?', options: ['10 cm²', '20 cm²', '24 cm²', '28 cm²'], answer: 2 },
    { q: 'Which is a prime number?', options: ['9', '15', '21', '29'], answer: 3 },
  ],
  English: [
    { q: 'Choose the correct sentence.', options: ['She go to school.', 'She goes to school.', 'She going school.', 'She gone school.'], answer: 1 },
    { q: 'What is the past tense of "teach"?', options: ['teached', 'taught', 'teach', 'teaching'], answer: 1 },
    { q: 'Pick the synonym for "happy".', options: ['sad', 'joyful', 'angry', 'tired'], answer: 1 },
    { q: 'Which word is a noun?', options: ['quickly', 'beautiful', 'teacher', 'run'], answer: 2 },
    { q: 'Choose the correct article: ___ apple.', options: ['a', 'an', 'the', 'none'], answer: 1 },
  ],
  Science: [
    { q: 'Water boils at what temperature at sea level?', options: ['50°C', '75°C', '100°C', '150°C'], answer: 2 },
    { q: 'What gas do plants absorb?', options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], answer: 2 },
    { q: 'The basic unit of life is the...', options: ['atom', 'cell', 'molecule', 'organ'], answer: 1 },
    { q: 'Which planet is closest to the sun?', options: ['Venus', 'Earth', 'Mercury', 'Mars'], answer: 2 },
    { q: 'Force equals mass times...', options: ['speed', 'acceleration', 'distance', 'time'], answer: 1 },
  ],
  Kinyarwanda: [
    { q: 'Muraho bisobanura iki?', options: ['Goodbye', 'Hello', 'Thank you', 'Sorry'], answer: 1 },
    { q: 'Murakoze bisobanura iki?', options: ['Welcome', 'Thank you', 'Good night', 'Please'], answer: 1 },
    { q: 'Amazi ni iki?', options: ['Fire', 'Water', 'Air', 'Soil'], answer: 1 },
    { q: 'Umwana ni iki?', options: ['Child', 'Parent', 'Teacher', 'Friend'], answer: 0 },
    { q: 'Ijambo "ishuri" risobanura iki?', options: ['Home', 'School', 'Market', 'Road'], answer: 1 },
  ],
};

async function ensureColumn(pool, table, column, definition) {
  await pool.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition}`);
}

async function initExtendedSchema(pool) {
  await pool.query('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check');
  await pool.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='users_role_check_v2') THEN ALTER TABLE users ADD CONSTRAINT users_role_check_v2 CHECK (role IN ('user','admin','tutor','parent')); END IF; END $$;");
  for (const [c, d] of [
    ['level', 'VARCHAR(50)'],
    ['learning_goals', 'TEXT'],
    ['notification_channels', "VARCHAR(50) DEFAULT 'email'"],
    ['phone_verified', 'BOOLEAN DEFAULT FALSE'],
  ]) await ensureColumn(pool, 'users', c, d);

  for (const [c, d] of [
    ['escrow_status', "VARCHAR(20) DEFAULT 'held'"],
    ['external_id', 'VARCHAR(255)'],
    ['metadata', "TEXT DEFAULT '{}'"],
    ['paid_at', 'TIMESTAMP'],
    ['refunded_at', 'TIMESTAMP'],
  ]) await ensureColumn(pool, 'payments', c, d);

  await pool.query(`CREATE TABLE IF NOT EXISTS payment_intents (
    id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind VARCHAR(30) NOT NULL, ref_id INT, amount NUMERIC(10,2) NOT NULL, currency VARCHAR(10) DEFAULT 'RWF',
    provider VARCHAR(30) DEFAULT 'dev', reference VARCHAR(120) NOT NULL UNIQUE, phone VARCHAR(50),
    status VARCHAR(20) DEFAULT 'pending', authorize_url TEXT, external_id VARCHAR(255),
    metadata TEXT DEFAULT '{}', created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS payouts (
    id SERIAL PRIMARY KEY, tutor_id INT REFERENCES tutors(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE SET NULL, payment_id INT REFERENCES payments(id) ON DELETE SET NULL,
    gross_amount NUMERIC(10,2) NOT NULL DEFAULT 0, fee_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
    amount NUMERIC(10,2) NOT NULL DEFAULT 0, currency VARCHAR(10) DEFAULT 'RWF',
    status VARCHAR(20) DEFAULT 'pending', provider VARCHAR(30) DEFAULT 'manual', reference VARCHAR(255),
    created_at TIMESTAMP DEFAULT NOW(), paid_at TIMESTAMP
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS webhook_events (
    id SERIAL PRIMARY KEY, provider VARCHAR(30) NOT NULL, event_id VARCHAR(255),
    payload TEXT, created_at TIMESTAMP DEFAULT NOW(), UNIQUE (provider, event_id)
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS reminders (
    id SERIAL PRIMARY KEY, session_id INT REFERENCES sessions(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, channel VARCHAR(30) NOT NULL,
    send_at TIMESTAMP NOT NULL, status VARCHAR(20) DEFAULT 'pending', sent_at TIMESTAMP,
    error TEXT, created_at TIMESTAMP DEFAULT NOW(), UNIQUE (session_id, user_id, channel)
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS message_logs (
    id SERIAL PRIMARY KEY, user_id INT REFERENCES users(id) ON DELETE SET NULL, channel VARCHAR(20),
    recipient VARCHAR(120), body TEXT, status VARCHAR(20), provider VARCHAR(30),
    created_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS tutor_verifications (
    id SERIAL PRIMARY KEY, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE SET NULL, id_type VARCHAR(50), id_number VARCHAR(120),
    document_url TEXT, diploma_url TEXT, subject_evidence TEXT,
    status VARCHAR(20) DEFAULT 'pending', review_notes TEXT, reviewed_by INT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP, created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (tutor_id)
  )`);
  for (const [c, d] of [['verification_status', "VARCHAR(20) DEFAULT 'unverified'"]]) await ensureColumn(pool, 'tutors', c, d);

  await pool.query(`CREATE TABLE IF NOT EXISTS lesson_generations (
    id SERIAL PRIMARY KEY, session_id INT REFERENCES sessions(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE SET NULL, type VARCHAR(30) NOT NULL,
    content TEXT NOT NULL, meta TEXT DEFAULT '{}', created_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS assessments (
    id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject VARCHAR(100) NOT NULL, score INT DEFAULT 0, level VARCHAR(30), answers TEXT DEFAULT '[]',
    created_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS parent_children (
    parent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    child_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    relation VARCHAR(50) DEFAULT 'guardian', created_at TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (parent_id, child_user_id)
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS push_subscriptions (
    id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TIMESTAMP DEFAULT NOW()
  )`);

  for (const [c, d] of [
    ['verified', 'BOOLEAN DEFAULT FALSE'],
    ['tutor_reply', 'TEXT'],
    ['status', "VARCHAR(20) DEFAULT 'published'"],
    ['photos', "TEXT DEFAULT '[]'"],
  ]) await ensureColumn(pool, 'tutor_reviews', c, d);

  await pool.query(`CREATE TABLE IF NOT EXISTS classrooms (
    id SERIAL PRIMARY KEY, session_id INT NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
    provider VARCHAR(30) DEFAULT 'jitsi', room_url TEXT NOT NULL, room_name VARCHAR(255),
    board_data TEXT DEFAULT '{}', recording_url TEXT, transcript TEXT,
    created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS assignments (
    id SERIAL PRIMARY KEY, tutor_id INT REFERENCES tutors(id) ON DELETE CASCADE,
    tutor_user_id INT REFERENCES users(id) ON DELETE SET NULL, student_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id INT REFERENCES sessions(id) ON DELETE SET NULL, title VARCHAR(255) NOT NULL, description TEXT,
    due_at TIMESTAMP, status VARCHAR(20) DEFAULT 'open', created_at TIMESTAMP DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS assignment_submissions (
    id SERIAL PRIMARY KEY, assignment_id INT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT, file_url TEXT,
    grade INT, feedback TEXT, status VARCHAR(20) DEFAULT 'submitted',
    submitted_at TIMESTAMP DEFAULT NOW(), graded_at TIMESTAMP, UNIQUE (assignment_id, user_id)
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS exams (
    id SERIAL PRIMARY KEY, title VARCHAR(255) NOT NULL, subject VARCHAR(100), level VARCHAR(50),
    type VARCHAR(30) DEFAULT 'practice', description TEXT, time_limit INT,
    created_by INT REFERENCES users(id) ON DELETE SET NULL, created_at TIMESTAMP DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS exam_questions (
    id SERIAL PRIMARY KEY, exam_id INT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    prompt TEXT NOT NULL, options TEXT DEFAULT '[]', answer INT NOT NULL, explanation TEXT,
    points INT DEFAULT 1, position INT DEFAULT 0
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS exam_attempts (
    id SERIAL PRIMARY KEY, exam_id INT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, answers TEXT DEFAULT '[]',
    score INT DEFAULT 0, total INT DEFAULT 0, feedback TEXT, created_at TIMESTAMP DEFAULT NOW()
  )`);

  for (const [c, d] of [['is_available_now', 'BOOLEAN DEFAULT FALSE'], ['available_until', 'TIMESTAMP']]) await ensureColumn(pool, 'tutors', c, d);
  await pool.query(`CREATE TABLE IF NOT EXISTS instant_requests (
    id SERIAL PRIMARY KEY, student_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject VARCHAR(150) NOT NULL, note TEXT, status VARCHAR(20) DEFAULT 'pending',
    tutor_id INT REFERENCES tutors(id) ON DELETE SET NULL, session_id INT REFERENCES sessions(id) ON DELETE SET NULL,
    expires_at TIMESTAMP NOT NULL, accepted_at TIMESTAMP, created_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS group_classes (
    id SERIAL PRIMARY KEY, tutor_id INT REFERENCES tutors(id) ON DELETE CASCADE,
    tutor_user_id INT REFERENCES users(id) ON DELETE SET NULL, title VARCHAR(255) NOT NULL,
    subject VARCHAR(120) NOT NULL, description TEXT, level VARCHAR(50),
    capacity INT DEFAULT 6, price_per_seat NUMERIC(10,2) DEFAULT 0, currency VARCHAR(10) DEFAULT 'RWF',
    start_at TIMESTAMP NOT NULL, duration INT DEFAULT 60, meeting_url TEXT,
    status VARCHAR(20) DEFAULT 'scheduled', created_at TIMESTAMP DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS group_enrollments (
    id SERIAL PRIMARY KEY, class_id INT NOT NULL REFERENCES group_classes(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, status VARCHAR(20) DEFAULT 'active',
    payment_status VARCHAR(20) DEFAULT 'pending', created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (class_id, user_id)
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS group_waitlist (
    id SERIAL PRIMARY KEY, class_id INT NOT NULL REFERENCES group_classes(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (class_id, user_id)
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS matching_profiles (
    user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, subject VARCHAR(120),
    level VARCHAR(50), goals TEXT, learning_style VARCHAR(80), budget NUMERIC(10,2),
    availability VARCHAR(120), updated_at TIMESTAMP DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS trial_replacements (
    id SERIAL PRIMARY KEY, original_session_id INT REFERENCES sessions(id) ON DELETE SET NULL,
    new_session_id INT REFERENCES sessions(id) ON DELETE SET NULL, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT, created_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS user_points (
    user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, points INT DEFAULT 0,
    streak INT DEFAULT 0, level INT DEFAULT 1, last_active TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS badges (
    id SERIAL PRIMARY KEY, code VARCHAR(60) UNIQUE NOT NULL, name VARCHAR(120) NOT NULL,
    description TEXT, icon VARCHAR(20) DEFAULT 'star', threshold INT DEFAULT 0
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS user_badges (
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    badge_id INT NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
    earned_at TIMESTAMP DEFAULT NOW(), PRIMARY KEY (user_id, badge_id)
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS certificates (
    id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL, level VARCHAR(50), issued_by INT REFERENCES users(id) ON DELETE SET NULL,
    issued_at TIMESTAMP DEFAULT NOW(), UNIQUE (user_id, title)
  )`);
  await pool.query(`INSERT INTO badges (code,name,description,icon,threshold) VALUES
    ('first_steps','First Steps','Earned 10 MENYA points','seedling',10),
    ('rising_star','Rising Star','Earned 100 MENYA points','star',100),
    ('scholar','Scholar','Earned 500 MENYA points','cap',500),
    ('champion','Champion','Earned 1000 MENYA points','trophy',1000)
    ON CONFLICT (code) DO NOTHING`);

  await pool.query(`CREATE TABLE IF NOT EXISTS community_posts (
    id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(30) DEFAULT 'question', title VARCHAR(255) NOT NULL, body TEXT NOT NULL,
    subject VARCHAR(120), status VARCHAR(20) DEFAULT 'published', is_pinned BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS community_comments (
    id SERIAL PRIMARY KEY, post_id INT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL,
    is_correction BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query('CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(status, send_at)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_assignments_student ON assignments(student_user_id)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_instant_status ON instant_requests(status, expires_at)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_community_type ON community_posts(type, created_at)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_exam_attempts_user ON exam_attempts(user_id)');
}

async function awardPoints(pool, userId, points, reason = 'activity') {
  try {
    await pool.query(
      `INSERT INTO user_points (user_id, points, streak, level, last_active, updated_at)
       VALUES ($1,$2,1,1,NOW(),NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         points = user_points.points + EXCLUDED.points,
         streak = CASE
           WHEN user_points.last_active IS NULL THEN 1
           WHEN user_points.last_active::date = CURRENT_DATE THEN user_points.streak
           WHEN user_points.last_active::date = CURRENT_DATE - INTERVAL '1 day' THEN user_points.streak + 1
           ELSE 1 END,
         level = GREATEST(1, ((user_points.points + EXCLUDED.points) / 100) + 1),
         last_active = NOW(), updated_at = NOW()`,
      [userId, points]
    );
    const { rows } = await pool.query('SELECT points FROM user_points WHERE user_id=$1', [userId]);
    const total = rows[0]?.points || 0;
    const badges = await pool.query('SELECT id, threshold FROM badges WHERE threshold > 0 AND threshold <= $1', [total]);
    for (const b of badges.rows) {
      await pool.query('INSERT INTO user_badges (user_id, badge_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [userId, b.id]);
    }
    if (total >= 1000) {
      await pool.query("INSERT INTO certificates (user_id,title,level) VALUES ($1,'MENYA Champion','Advanced') ON CONFLICT (user_id,title) DO NOTHING", [userId]);
    }
    return total;
  } catch (err) {
    console.error('awardPoints failed:', err.message);
    return 0;
  }
}

async function buildProgress(pool, userId) {
  const [user, sessionStats, assignmentStats, examStats, flashStats, notes, points, badges, certs] = await Promise.all([
    pool.query('SELECT id,name,email,role,level,learning_goals,created_at FROM users WHERE id=$1', [userId]),
    pool.query(`SELECT COUNT(*) FILTER (WHERE status='completed') AS completed,
      COUNT(*) FILTER (WHERE status='scheduled') AS scheduled,
      COUNT(*) FILTER (WHERE status='cancelled') AS cancelled,
      COUNT(*) AS total,
      COALESCE(SUM(duration) FILTER (WHERE status='completed'),0) AS minutes
      FROM sessions WHERE student_user_id=$1`, [userId]),
    pool.query(`SELECT COUNT(*) FILTER (WHERE s.status IN ('submitted','graded')) AS submitted,
      COUNT(*) FILTER (WHERE s.status='graded') AS graded,
      COALESCE(ROUND(AVG(s.grade) FILTER (WHERE s.grade IS NOT NULL),1),0) AS avg_grade
      FROM assignment_submissions s WHERE s.user_id=$1`, [userId]),
    pool.query(`SELECT COUNT(*) AS attempts, COALESCE(ROUND(AVG((score::numeric/total)*100) FILTER (WHERE total>0),1),0) AS avg_percent
      FROM exam_attempts WHERE user_id=$1`, [userId]),
    pool.query(`SELECT COUNT(*) AS total, COALESCE(ROUND(AVG(mastery),1),0) AS avg_mastery,
      COUNT(*) FILTER (WHERE mastery >= 80) AS mastered FROM flashcards WHERE user_id=$1`, [userId]),
    pool.query(`SELECT n.*, s.subject, s.session_date FROM lesson_notes n JOIN sessions s ON n.session_id=s.id
      WHERE n.student_user_id=$1 ORDER BY n.updated_at DESC LIMIT 10`, [userId]),
    pool.query('SELECT points, streak, level, last_active FROM user_points WHERE user_id=$1', [userId]),
    pool.query(`SELECT b.code, b.name, b.description, b.icon, ub.earned_at FROM user_badges ub
      JOIN badges b ON ub.badge_id=b.id WHERE ub.user_id=$1 ORDER BY ub.earned_at DESC`, [userId]),
    pool.query('SELECT * FROM certificates WHERE user_id=$1 ORDER BY issued_at DESC', [userId]),
  ]);
  const weak = await pool.query(`SELECT e.subject, ROUND(AVG((a.score::numeric/a.total)*100),1) AS avg
    FROM exam_attempts a JOIN exams e ON a.exam_id=e.id WHERE a.user_id=$1 AND a.total>0
    GROUP BY e.subject ORDER BY avg ASC LIMIT 5`, [userId]);
  return {
    user: user.rows[0] || null,
    sessions: sessionStats.rows[0],
    assignments: assignmentStats.rows[0],
    exams: examStats.rows[0],
    flashcards: flashStats.rows[0],
    notes: notes.rows,
    points: points.rows[0] || { points: 0, streak: 0, level: 1 },
    badges: badges.rows,
    certificates: certs.rows,
    weakSubjects: weak.rows,
  };
}

function register(ctx) {
  const { app, pool, bcrypt, jwt, JWT_SECRET, sendMail, randomToken, hashToken, isEmail, toNum, parseJSON, getTutorByUserId, getOrCreateLearnerForUser, hasSessionConflict, authenticateToken, adminOnly, tutorOrAdminOnly, isSuperAdmin } = ctx;
  const q = async (sql, params) => (await pool.query(sql, params)).rows;
  const one = async (sql, params) => (await q(sql, params))[0] || null;
  const APP_URL = ctx.APP_URL;

  async function canAccessSession(user, sessionId) {
    const s = await one('SELECT * FROM sessions WHERE id=$1', [sessionId]);
    if (!s) return null;
    if (user.role === 'admin') return s;
    if (user.role === 'tutor') {
      const t = await getTutorByUserId(user.id);
      if (t && (String(t.id) === String(s.tutor_id) || String(user.id) === String(s.tutor_user_id))) return s;
    }
    if (String(user.id) === String(s.student_user_id)) return s;
    const learner = await one('SELECT * FROM learners WHERE id=$1', [s.learner_id]);
    if (learner && String(learner.user_id) === String(user.id)) return s;
    return null;
  }

  async function canViewUser(req, targetId) {
    if (String(req.user.id) === String(targetId)) return true;
    if (req.user.role === 'admin') return true;
    if (req.user.role === 'parent') {
      const link = await one('SELECT 1 FROM parent_children WHERE parent_id=$1 AND child_user_id=$2', [req.user.id, targetId]);
      return Boolean(link);
    }
    if (req.user.role === 'tutor') {
      const t = await getTutorByUserId(req.user.id);
      if (!t) return false;
      const related = await one(`SELECT 1 FROM learners l WHERE l.user_id=$1 AND (
        EXISTS (SELECT 1 FROM sessions s WHERE s.learner_id=l.id AND s.tutor_id=$2)
        OR EXISTS (SELECT 1 FROM subscriptions sub WHERE sub.student_user_id=l.user_id AND sub.tutor_id=$2)
        OR EXISTS (SELECT 1 FROM conversations c WHERE c.student_user_id=l.user_id AND c.tutor_id=$2)) LIMIT 1`, [targetId, t.id]);
      return Boolean(related);
    }
    return false;
  }

  async function logMessage(userId, channel, recipient, body, status, provider) {
    await pool.query('INSERT INTO message_logs (user_id,channel,recipient,body,status,provider) VALUES ($1,$2,$3,$4,$5,$6)',
      [userId, channel, recipient, body, status, provider]).catch(() => {});
  }

  async function pushToUser(userId, title, body) {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return { sent: 0, dev: true };
    let webpush;
    try { webpush = require('web-push'); } catch { return { sent: 0, dev: true, error: 'web-push not installed' }; }
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:no-reply@menya.local', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    const subs = await q('SELECT * FROM push_subscriptions WHERE user_id=$1', [userId]);
    let sent = 0;
    for (const s of subs) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body }));
        sent++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) await pool.query('DELETE FROM push_subscriptions WHERE id=$1', [s.id]);
      }
    }
    return { sent };
  }
  ctx.pushToUser = pushToUser;

  // ── Payments, escrow & payouts ─────────────────────────────────────────────
  async function resolveIntentAmount(intent) {
    const { kind, ref_id } = intent;
    if (kind === 'trial' || kind === 'booking') {
      const s = await one('SELECT * FROM sessions WHERE id=$1', [ref_id]);
      if (!s) return null;
      return { amount: toNum(s.price), currency: 'RWF', session_id: s.id, tutor_id: s.tutor_id, description: `Session #${s.id}` };
    }
    if (kind === 'subscription') {
      const s = await one('SELECT * FROM subscriptions WHERE id=$1', [ref_id]);
      if (!s) return null;
      return { amount: toNum(s.price_per_lesson) * toNum(s.lessons_per_cycle), currency: s.currency || 'RWF', subscription_id: s.id, tutor_id: s.tutor_id, description: `Subscription #${s.id}` };
    }
    if (kind === 'group') {
      const c = await one('SELECT * FROM group_classes WHERE id=$1', [ref_id]);
      if (!c) return null;
      return { amount: toNum(c.price_per_seat), currency: c.currency || 'RWF', group_class_id: c.id, tutor_id: c.tutor_id, description: `Group class #${c.id}` };
    }
    return null;
  }

  async function fulfillIntent(intent, providerRef, providerName) {
    if (intent.status === 'succeeded') return;
    const resolved = await resolveIntentAmount(intent);
    await pool.query("UPDATE payment_intents SET status='succeeded', external_id=$1, updated_at=NOW() WHERE id=$2", [providerRef || null, intent.id]);
    const existing = await one('SELECT id FROM payments WHERE reference=$1', [intent.reference]);
    let paymentId = existing?.id;
    if (!paymentId) {
      const res = await pool.query(
        `INSERT INTO payments (user_id,subscription_id,session_id,amount,currency,status,provider,reference,escrow_status,external_id,paid_at,metadata)
         VALUES ($1,$2,$3,$4,$5,'paid',$6,$7,'held',$8,NOW(),$9) RETURNING id`,
        [intent.user_id, resolved?.subscription_id || null, resolved?.session_id || null, intent.amount, intent.currency, providerName || intent.provider, intent.reference, providerRef || null, JSON.stringify({ kind: intent.kind, ref_id: intent.ref_id })]
      );
      paymentId = res.rows[0].id;
    }
    if (intent.kind === 'group' && resolved?.group_class_id) {
      await pool.query("UPDATE group_enrollments SET payment_status='paid', status='active' WHERE class_id=$1 AND user_id=$2", [resolved.group_class_id, intent.user_id]);
    }
    return paymentId;
  }

  app.post('/api/payments/intent', authenticateToken, async (req, res) => {
    try {
      const kind = String(req.body.kind || '').trim();
      const refId = req.body.ref_id ? Number(req.body.ref_id) : null;
      if (!['trial', 'booking', 'subscription', 'group'].includes(kind)) return res.status(400).json({ error: 'Unsupported payment kind' });
      const preview = await resolveIntentAmount({ kind, ref_id: refId });
      if (!preview) return res.status(404).json({ error: 'Related record not found' });
      if (kind !== 'group') {
        const owner = await one(
          kind === 'subscription' ? 'SELECT student_user_id FROM subscriptions WHERE id=$1' :
          kind === 'trial' || kind === 'booking' ? 'SELECT student_user_id FROM sessions WHERE id=$1' : 'SELECT 1',
          [refId]
        );
        if (owner && owner.student_user_id && String(owner.student_user_id) !== String(req.user.id) && req.user.role !== 'admin') {
          return res.status(403).json({ error: 'Not authorized for this payment' });
        }
      }
      const reference = `menya_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const provider = req.body.provider || external.paymentMode();
      let created;
      try {
        created = await external.createPaymentIntent({
          reference, amount: preview.amount, currency: preview.currency,
          email: req.user.email, phone: req.body.phone || req.user.phone,
          provider, description: preview.description,
          redirectUrl: `${APP_URL}/dashboard?payment=success&reference=${reference}`,
        });
      } catch (err) {
        return res.status(502).json({ error: `Payment provider error: ${err.message}` });
      }
      const row = await one(
        `INSERT INTO payment_intents (user_id,kind,ref_id,amount,currency,provider,reference,phone,status,authorize_url,metadata)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9,$10) RETURNING *`,
        [req.user.id, kind, refId, preview.amount, preview.currency, created.provider, reference, req.body.phone || null, created.authorizeUrl || null, JSON.stringify({ description: preview.description })]
      );
      res.json({ ...row, dev: created.dev || false, devMode: external.paymentMode() === 'dev' });
    } catch (err) { console.error('payment intent error', err); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/payments/intents/:id/confirm', authenticateToken, async (req, res) => {
    try {
      const intent = await one('SELECT * FROM payment_intents WHERE id=$1', [req.params.id]);
      if (!intent) return res.status(404).json({ error: 'Payment intent not found' });
      const devAllowed = external.paymentMode() === 'dev' && (process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_PAYMENTS === '1');
      if (String(intent.user_id) !== String(req.user.id) && req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized' });
      if (!devAllowed && req.user.role !== 'admin') return res.status(400).json({ error: 'Payment confirmation must come from the provider webhook' });
      const paymentId = await fulfillIntent(intent, req.body.provider_ref || `dev_${Date.now()}`, devAllowed ? 'dev' : intent.provider);
      res.json({ success: true, payment_id: paymentId });
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/payments/webhook/:provider', async (req, res) => {
    try {
      const provider = String(req.params.provider || '').toLowerCase();
      const raw = req.rawBody || JSON.stringify(req.body || {});
      if (!external.verifyWebhook(provider, raw, req.headers)) return res.status(401).json({ error: 'Invalid signature' });
      const payload = req.body || {};
      const eventId = payload?.data?.id || payload?.id || payload?.reference || crypto.createHash('sha1').update(raw).digest('hex');
      await pool.query('INSERT INTO webhook_events (provider,event_id,payload) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [provider, String(eventId), raw]).catch(() => {});
      const data = payload.data || payload;
      const reference = data.tx_ref || data.txRef || data.reference || payload.tx_ref || payload.reference;
      const status = String(data.status || payload.status || '').toLowerCase();
      if (!reference) return res.json({ received: true });
      const intent = await one('SELECT * FROM payment_intents WHERE reference=$1', [reference]);
      if (!intent) return res.json({ received: true });
      const success = ['successful', 'success', 'paid', 'completed', 'succeeded'].includes(status);
      if (success) await fulfillIntent(intent, String(data.id || data.transaction_id || ''), provider);
      else if (['failed', 'cancelled', 'canceled'].includes(status)) await pool.query("UPDATE payment_intents SET status='failed',updated_at=NOW() WHERE id=$1", [intent.id]);
      res.json({ received: true });
    } catch (err) { console.error('webhook error', err); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/payments/history', authenticateToken, async (req, res) => {
    try {
      const where = req.user.role === 'admin' ? '' : 'WHERE p.user_id=' + Number(req.user.id);
      const rows = await q(`SELECT p.*, u.name AS user_name, t.name AS tutor_name FROM payments p
        LEFT JOIN users u ON p.user_id=u.id LEFT JOIN sessions s ON p.session_id=s.id
        LEFT JOIN tutors t ON s.tutor_id=t.id ${where} ORDER BY p.created_at DESC LIMIT 200`);
      res.json(rows);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/admin/payments/:id/release', authenticateToken, adminOnly, async (req, res) => {
    try {
      const p = await one('SELECT * FROM payments WHERE id=$1', [req.params.id]);
      if (!p) return res.status(404).json({ error: 'Payment not found' });
      if (p.escrow_status === 'released') return res.json({ success: true, alreadyReleased: true });
      let tutorId = null;
      if (p.session_id) tutorId = (await one('SELECT tutor_id FROM sessions WHERE id=$1', [p.session_id]))?.tutor_id;
      if (!tutorId && p.subscription_id) tutorId = (await one('SELECT tutor_id FROM subscriptions WHERE id=$1', [p.subscription_id]))?.tutor_id;
      const tutor = tutorId ? await one('SELECT id,user_id FROM tutors WHERE id=$1', [tutorId]) : null;
      const feePercent = toNum(process.env.PLATFORM_FEE_PERCENT, 15);
      const gross = toNum(p.amount);
      const fee = Math.round(gross * feePercent) / 100;
      const net = Math.max(0, gross - fee);
      await pool.query("UPDATE payments SET escrow_status='released' WHERE id=$1", [p.id]);
      if (tutor) {
        await pool.query(`INSERT INTO payouts (tutor_id,user_id,payment_id,gross_amount,fee_amount,amount,currency,status,provider,reference)
          VALUES ($1,$2,$3,$4,$5,$6,$7,'pending','manual',$8)`,
          [tutor.id, tutor.user_id, p.id, gross, fee, net, p.currency || 'RWF', `payout-${p.id}-${Date.now()}`]);
      }
      res.json({ success: true, escrow: 'released', payout: tutor ? net : 0, fee });
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/admin/payouts', authenticateToken, adminOnly, async (req, res) => {
    try { res.json(await q(`SELECT pa.*, t.name AS tutor_name, t.email AS tutor_email FROM payouts pa LEFT JOIN tutors t ON pa.tutor_id=t.id ORDER BY pa.created_at DESC`)); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/admin/payouts/:id/pay', authenticateToken, adminOnly, async (req, res) => {
    try {
      await pool.query("UPDATE payouts SET status='paid', paid_at=NOW(), reference=COALESCE($1,reference) WHERE id=$2", [req.body.reference || null, req.params.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/tutor/payouts', authenticateToken, async (req, res) => {
    try {
      const t = await getTutorByUserId(req.user.id);
      if (!t) return res.json([]);
      res.json(await q('SELECT * FROM payouts WHERE tutor_id=$1 ORDER BY created_at DESC', [t.id]));
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Tutor verification ─────────────────────────────────────────────────────
  app.get('/api/tutor/verification', authenticateToken, async (req, res) => {
    try {
      const t = await getTutorByUserId(req.user.id);
      if (!t) return res.status(404).json({ error: 'Tutor profile not found' });
      const v = await one('SELECT * FROM tutor_verifications WHERE tutor_id=$1', [t.id]);
      res.json(v || { status: 'unverified', tutor_id: t.id });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/tutor/verification', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      let t;
      if (req.user.role === 'admin' && req.body.tutor_id) t = await one('SELECT * FROM tutors WHERE id=$1', [req.body.tutor_id]);
      else t = await getTutorByUserId(req.user.id);
      if (!t) return res.status(404).json({ error: 'Tutor profile not found' });
      const b = req.body;
      const row = await one(`INSERT INTO tutor_verifications (tutor_id,user_id,id_type,id_number,document_url,diploma_url,subject_evidence,status,updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'pending',NOW())
        ON CONFLICT (tutor_id) DO UPDATE SET id_type=EXCLUDED.id_type,id_number=EXCLUDED.id_number,document_url=EXCLUDED.document_url,
          diploma_url=EXCLUDED.diploma_url,subject_evidence=EXCLUDED.subject_evidence,status='pending',review_notes=NULL,reviewed_by=NULL,reviewed_at=NULL,updated_at=NOW()
        RETURNING *`,
        [t.id, req.user.id, b.id_type || 'national_id', b.id_number || '', b.document_url || '', b.diploma_url || '', b.subject_evidence || '']);
      await pool.query("UPDATE tutors SET verification_status='pending' WHERE id=$1", [t.id]);
      res.json(row);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/admin/tutor-verifications', authenticateToken, adminOnly, async (req, res) => {
    try { res.json(await q(`SELECT v.*, t.name AS tutor_name, t.email AS tutor_email, t.subject FROM tutor_verifications v JOIN tutors t ON v.tutor_id=t.id ORDER BY v.updated_at DESC`)); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/admin/tutor-verifications/:id', authenticateToken, adminOnly, async (req, res) => {
    try {
      const status = String(req.body.status || '').toLowerCase();
      if (!['approved', 'rejected', 'pending'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
      const v = await one('SELECT * FROM tutor_verifications WHERE id=$1', [req.params.id]);
      if (!v) return res.status(404).json({ error: 'Verification not found' });
      await pool.query("UPDATE tutor_verifications SET status=$1, review_notes=$2, reviewed_by=$3, reviewed_at=NOW(), updated_at=NOW() WHERE id=$4",
        [status, req.body.review_notes || '', req.user.id, v.id]);
      await pool.query("UPDATE tutors SET is_verified=$1, verification_status=$2 WHERE id=$3", [status === 'approved', status, v.tutor_id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── AI lesson generation ───────────────────────────────────────────────────
  app.post('/api/sessions/:id/ai/:type', authenticateToken, async (req, res) => {
    try {
      const session = await canAccessSession(req.user, req.params.id);
      if (!session) return res.status(404).json({ error: 'Session not found' });
      const type = String(req.params.type || 'summary').toLowerCase();
      if (!['summary', 'exercises', 'vocabulary', 'feedback'].includes(type)) return res.status(400).json({ error: 'Unsupported generation type' });
      const [notes, insights] = await Promise.all([
        one('SELECT * FROM lesson_notes WHERE session_id=$1', [session.id]),
        one('SELECT * FROM lesson_insights WHERE session_id=$1', [session.id]),
      ]);
      const context = {
        subject: session.subject, duration: session.duration,
        summary: notes?.summary || '', homework: notes?.homework || '', objectives: notes?.objectives || '',
        vocabulary: notes?.vocabulary || '', grammar: notes?.grammar || '',
        talk: insights ? { tutor: insights.tutor_talk_pct, student: insights.student_talk_pct } : null,
        feedback: insights?.feedback || '',
      };
      const instructions = {
        summary: 'Write a clear 4-6 sentence lesson summary for the learner, then 3 bullet takeaways.',
        exercises: 'Create 5 practice exercises with brief answers based on this lesson. Number them.',
        vocabulary: 'Extract and expand key vocabulary into a table of term, meaning, and example sentence (max 10).',
        feedback: 'Write encouraging, specific tutor feedback with 2 strengths and 2 next steps.',
      };
      let content = await external.aiGenerate({
        system: 'You are MENYA, a precise and encouraging tutoring assistant. Use plain language. Never invent facts not in the lesson context.',
        prompt: `${instructions[type]}\n\nLesson context:\n${JSON.stringify(context, null, 2)}`,
      }).catch(() => null);
      if (!content) {
        content = type === 'summary'
          ? `Lesson summary (${context.subject || 'session'}):\n- We reviewed the core concepts from this session.\n- Key objectives: ${context.objectives || 'as discussed'}.\n- Homework: ${context.homework || 'complete the practice set'}.\n\nTakeaways:\n1. Revise today's notes before the next lesson.\n2. Practise the new vocabulary aloud.\n3. Bring questions to your next session.`
          : type === 'exercises'
            ? `Practice exercises (${context.subject || 'session'}):\n1. Explain the main idea in your own words.\n2. Give two examples.\n3. Solve a similar problem step by step.\n4. List one common mistake to avoid.\n5. Write a short reflection on what you found hard.\n\n(Configure AI_API_KEY for personalised exercises.)`
            : type === 'vocabulary'
              ? `Vocabulary practice:\n- Term: ${context.vocabulary || 'key term'}\n- Meaning: add the definition from your notes.\n- Example: write a sentence of your own.\n\n(Configure AI_API_KEY for AI-generated vocabulary.)`
              : `Feedback: You engaged well with ${context.subject || 'the lesson'}. Strengths: participation and effort. Next steps: review the notes and complete the homework before the next session.`;
      }
      const row = await one('INSERT INTO lesson_generations (session_id,user_id,type,content,meta) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [session.id, req.user.id, type, content, JSON.stringify({ ai: external.aiEnabled() })]);
      res.json(row);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/sessions/:id/ai', authenticateToken, async (req, res) => {
    try {
      const session = await canAccessSession(req.user, req.params.id);
      if (!session) return res.status(404).json({ error: 'Session not found' });
      res.json(await q('SELECT * FROM lesson_generations WHERE session_id=$1 ORDER BY created_at DESC', [session.id]));
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Placement tests & assessments ──────────────────────────────────────────
  app.get('/api/assessments/subjects', (req, res) => res.json(Object.keys(ASSESSMENT_BANK)));
  app.get('/api/assessments/questions', (req, res) => {
    const subject = String(req.query.subject || 'Mathematics');
    const bank = ASSESSMENT_BANK[subject] || ASSESSMENT_BANK.Mathematics;
    res.json({ subject: ASSESSMENT_BANK[subject] ? subject : 'Mathematics', questions: bank.map(({ q, options }) => ({ q, options })) });
  });
  app.post('/api/assessments', authenticateToken, async (req, res) => {
    try {
      const subject = String(req.body.subject || 'Mathematics');
      const bank = ASSESSMENT_BANK[subject];
      if (!bank) return res.status(400).json({ error: 'Unknown subject' });
      const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
      let correct = 0;
      bank.forEach((item, i) => { if (Number(answers[i]) === item.answer) correct++; });
      const score = Math.round((correct / bank.length) * 100);
      const level = score < 40 ? 'Beginner' : score <= 70 ? 'Intermediate' : 'Advanced';
      const row = await one('INSERT INTO assessments (user_id,subject,score,level,answers) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [req.user.id, subject, score, level, JSON.stringify(answers)]);
      await pool.query('UPDATE users SET level=COALESCE(level,$1) WHERE id=$2', [level, req.user.id]);
      await awardPoints(pool, req.user.id, 20, 'assessment');
      res.json(row);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/assessments/mine', authenticateToken, async (req, res) => {
    try { res.json(await q('SELECT * FROM assessments WHERE user_id=$1 ORDER BY created_at DESC', [req.user.id])); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Parent / guardian accounts ─────────────────────────────────────────────
  app.get('/api/parent/children', authenticateToken, async (req, res) => {
    try {
      if (req.user.role !== 'parent' && req.user.role !== 'admin') return res.status(403).json({ error: 'Parent access required' });
      const rows = await q(`SELECT u.id,u.name,u.email,u.level,u.learning_goals,pc.relation,pc.created_at,
        (SELECT points FROM user_points WHERE user_id=u.id) AS points
        FROM parent_children pc JOIN users u ON pc.child_user_id=u.id
        WHERE pc.parent_id=$1 ORDER BY u.name ASC`, [req.user.id]);
      res.json(rows);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/parent/children', authenticateToken, async (req, res) => {
    try {
      if (req.user.role !== 'parent' && req.user.role !== 'admin') return res.status(403).json({ error: 'Parent access required' });
      const email = String(req.body.email || '').trim().toLowerCase();
      if (!isEmail(email)) return res.status(400).json({ error: 'Valid child email required' });
      const child = await one("SELECT id,name,email FROM users WHERE LOWER(email)=$1 AND role='user'", [email]);
      if (!child) return res.status(404).json({ error: 'No learner account with that email' });
      if (String(child.id) === String(req.user.id)) return res.status(400).json({ error: 'Cannot link your own account' });
      await pool.query('INSERT INTO parent_children (parent_id,child_user_id,relation) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
        [req.user.id, child.id, req.body.relation || 'guardian']);
      res.json({ success: true, child });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.delete('/api/parent/children/:id', authenticateToken, async (req, res) => {
    try {
      await pool.query('DELETE FROM parent_children WHERE parent_id=$1 AND child_user_id=$2', [req.user.id, req.params.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/parent/children/:id/progress', authenticateToken, async (req, res) => {
    try {
      if (!(await canViewUser(req, req.params.id))) return res.status(403).json({ error: 'Not authorized' });
      res.json(await buildProgress(pool, req.params.id));
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/parent/children/:id/tutors', authenticateToken, async (req, res) => {
    try {
      if (!(await canViewUser(req, req.params.id))) return res.status(403).json({ error: 'Not authorized' });
      const rows = await q(`SELECT DISTINCT t.id,t.user_id,t.name,t.email,t.subject,t.status
        FROM tutors t WHERE t.status='active' AND (
          EXISTS (SELECT 1 FROM conversations c WHERE c.student_user_id=$1 AND c.tutor_id=t.id)
          OR EXISTS (SELECT 1 FROM subscriptions s WHERE s.student_user_id=$1 AND s.tutor_id=t.id)
          OR EXISTS (SELECT 1 FROM sessions se JOIN learners l ON se.learner_id=l.id WHERE l.user_id=$1 AND se.tutor_id=t.id)
        ) ORDER BY t.name ASC`, [req.params.id]);
      if (rows.length > 0) return res.json(rows);
      res.json(await q("SELECT id,user_id,name,email,subject,status FROM tutors WHERE status='active' ORDER BY name ASC"));
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Push notifications (PWA) ───────────────────────────────────────────────
  app.get('/api/push/public-key', (req, res) => res.json({ key: process.env.VAPID_PUBLIC_KEY || '' }));
  app.post('/api/push/subscribe', authenticateToken, async (req, res) => {
    try {
      const sub = req.body || {};
      if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return res.status(400).json({ error: 'Invalid subscription' });
      await pool.query(`INSERT INTO push_subscriptions (user_id,endpoint,p256dh,auth) VALUES ($1,$2,$3,$4)
        ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth`,
        [req.user.id, sub.endpoint, sub.keys.p256dh, sub.keys.auth]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.delete('/api/push/unsubscribe', authenticateToken, async (req, res) => {
    try {
      await pool.query('DELETE FROM push_subscriptions WHERE user_id=$1 AND endpoint=$2', [req.user.id, req.body.endpoint || '']);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/push/test', authenticateToken, async (req, res) => {
    try { res.json(await pushToUser(req.user.id, 'MENYA', 'Push notifications are working.')); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/auth/notification-preferences', authenticateToken, async (req, res) => {
    try {
      const channels = Array.isArray(req.body.channels) ? req.body.channels.filter(c => ['email', 'sms', 'whatsapp', 'push'].includes(c)) : ['email'];
      await pool.query('UPDATE users SET notification_channels=$1 WHERE id=$2', [channels.join(',') || 'email', req.user.id]);
      res.json({ success: true, channels });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Classroom & whiteboard ─────────────────────────────────────────────────
  async function getOrCreateClassroom(session) {
    let room = await one('SELECT * FROM classrooms WHERE session_id=$1', [session.id]);
    if (room) return room;
    const created = await external.createClassroomRoom(session.id);
    room = await one(`INSERT INTO classrooms (session_id,provider,room_url,room_name) VALUES ($1,$2,$3,$4)
      ON CONFLICT (session_id) DO UPDATE SET room_url=classrooms.room_url RETURNING *`,
      [session.id, created.provider, created.room_url, created.room_name]);
    return room;
  }
  app.get('/api/sessions/:id/classroom', authenticateToken, async (req, res) => {
    try {
      const session = await canAccessSession(req.user, req.params.id);
      if (!session) return res.status(404).json({ error: 'Session not found' });
      const room = await getOrCreateClassroom(session);
      res.json(room);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/sessions/:id/classroom/board', authenticateToken, async (req, res) => {
    try {
      const session = await canAccessSession(req.user, req.params.id);
      if (!session) return res.status(404).json({ error: 'Session not found' });
      const room = await getOrCreateClassroom(session);
      const data = typeof req.body.data === 'string' ? req.body.data : JSON.stringify(req.body.data || {});
      if (data.length > 500000) return res.status(413).json({ error: 'Board data too large' });
      await pool.query('UPDATE classrooms SET board_data=$1, updated_at=NOW() WHERE id=$2', [data, room.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/sessions/:id/classroom/recording', authenticateToken, async (req, res) => {
    try {
      const session = await canAccessSession(req.user, req.params.id);
      if (!session) return res.status(404).json({ error: 'Session not found' });
      const room = await getOrCreateClassroom(session);
      if (req.user.role !== 'admin' && String(session.tutor_user_id) !== String(req.user.id)) return res.status(403).json({ error: 'Only the tutor can update recordings' });
      await pool.query('UPDATE classrooms SET recording_url=COALESCE($1,recording_url), transcript=COALESCE($2,transcript), updated_at=NOW() WHERE id=$3',
        [req.body.recording_url || null, req.body.transcript || null, room.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Homework / assignments ─────────────────────────────────────────────────
  app.get('/api/assignments', authenticateToken, async (req, res) => {
    try {
      let rows;
      if (req.user.role === 'admin') rows = await q(`SELECT a.*, tu.name AS tutor_name, su.name AS student_name FROM assignments a
        LEFT JOIN users tu ON a.tutor_user_id=tu.id LEFT JOIN users su ON a.student_user_id=su.id ORDER BY a.created_at DESC`);
      else if (req.user.role === 'tutor') rows = await q(`SELECT a.*, su.name AS student_name FROM assignments a
        LEFT JOIN users su ON a.student_user_id=su.id WHERE a.tutor_user_id=$1 ORDER BY a.created_at DESC`, [req.user.id]);
      else if (req.user.role === 'parent') rows = await q(`SELECT a.*, su.name AS student_name FROM assignments a
        JOIN parent_children pc ON pc.child_user_id=a.student_user_id LEFT JOIN users su ON a.student_user_id=su.id
        WHERE pc.parent_id=$1 ORDER BY a.created_at DESC`, [req.user.id]);
      else rows = await q(`SELECT a.*, tu.name AS tutor_name FROM assignments a
        LEFT JOIN users tu ON a.tutor_user_id=tu.id WHERE a.student_user_id=$1 ORDER BY a.created_at DESC`, [req.user.id]);
      const emp = ['admin', 'tutor', 'parent'].includes(req.user.role);
      if (emp) {
        for (const a of rows) a.submission = await one('SELECT * FROM assignment_submissions WHERE assignment_id=$1', [a.id]);
      } else {
        for (const a of rows) a.submission = await one('SELECT * FROM assignment_submissions WHERE assignment_id=$1 AND user_id=$2', [a.id, req.user.id]);
      }
      res.json(rows);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/assignments', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const b = req.body;
      const studentId = Number(b.student_user_id);
      if (!studentId || !b.title) return res.status(400).json({ error: 'student_user_id and title are required' });
      let tutor = req.user.role === 'admin' && b.tutor_id ? await one('SELECT * FROM tutors WHERE id=$1', [b.tutor_id]) : await getTutorByUserId(req.user.id);
      const row = await one(`INSERT INTO assignments (tutor_id,tutor_user_id,student_user_id,session_id,title,description,due_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [tutor?.id || null, req.user.id, studentId, b.session_id || null, b.title, b.description || '', b.due_at || null]);
      await pushToUser(studentId, 'New homework', b.title).catch(() => {});
      res.json(row);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/assignments/:id/submit', authenticateToken, async (req, res) => {
    try {
      const a = await one('SELECT * FROM assignments WHERE id=$1', [req.params.id]);
      if (!a) return res.status(404).json({ error: 'Assignment not found' });
      if (String(a.student_user_id) !== String(req.user.id) && req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized' });
      const row = await one(`INSERT INTO assignment_submissions (assignment_id,user_id,body,file_url,status,submitted_at)
        VALUES ($1,$2,$3,$4,'submitted',NOW())
        ON CONFLICT (assignment_id,user_id) DO UPDATE SET body=EXCLUDED.body,file_url=EXCLUDED.file_url,status='submitted',submitted_at=NOW(),grade=NULL,feedback=NULL,graded_at=NULL
        RETURNING *`, [a.id, req.user.id, req.body.body || '', req.body.file_url || '']);
      await awardPoints(pool, req.user.id, 10, 'homework');
      res.json(row);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/assignments/:id/grade', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const a = await one('SELECT * FROM assignments WHERE id=$1', [req.params.id]);
      if (!a) return res.status(404).json({ error: 'Assignment not found' });
      if (req.user.role !== 'admin' && String(a.tutor_user_id) !== String(req.user.id)) return res.status(403).json({ error: 'Not authorized' });
      const row = await one(`UPDATE assignment_submissions SET grade=$1,feedback=$2,status='graded',graded_at=NOW()
        WHERE assignment_id=$3 RETURNING *`, [toNum(req.body.grade), req.body.feedback || '', a.id]);
      if (!row) return res.status(404).json({ error: 'No submission to grade' });
      await awardPoints(pool, a.student_user_id, 15, 'graded homework');
      res.json(row);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Exams / practice papers ────────────────────────────────────────────────
  app.get('/api/exams', authenticateToken, async (req, res) => {
    try { res.json(await q('SELECT e.*, u.name AS creator_name, (SELECT COUNT(*) FROM exam_questions WHERE exam_id=e.id) AS question_count FROM exams e LEFT JOIN users u ON e.created_by=u.id ORDER BY e.created_at DESC')); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/exams/:id', authenticateToken, async (req, res) => {
    try {
      const exam = await one('SELECT * FROM exams WHERE id=$1', [req.params.id]);
      if (!exam) return res.status(404).json({ error: 'Exam not found' });
      const isCreator = String(exam.created_by) === String(req.user.id) || req.user.role === 'admin';
      const questions = await q('SELECT * FROM exam_questions WHERE exam_id=$1 ORDER BY position ASC, id ASC', [exam.id]);
      res.json({ ...exam, questions: questions.map(item => ({ ...item, options: parseJSON(item.options, []), answer: isCreator ? item.answer : undefined, explanation: isCreator ? item.explanation : undefined })) });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/exams', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const b = req.body;
      if (!b.title || !Array.isArray(b.questions) || !b.questions.length) return res.status(400).json({ error: 'title and questions are required' });
      const exam = await one('INSERT INTO exams (title,subject,level,type,description,time_limit,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
        [b.title, b.subject || '', b.level || '', b.type || 'practice', b.description || '', b.time_limit || null, req.user.id]);
      let pos = 0;
      for (const item of b.questions) {
        const opts = Array.isArray(item.options) ? item.options : [];
        await pool.query('INSERT INTO exam_questions (exam_id,prompt,options,answer,explanation,points,position) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [exam.id, item.prompt || item.q || '', JSON.stringify(opts), toNum(item.answer), item.explanation || '', toNum(item.points, 1), pos++]);
      }
      res.json(exam);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/exams/:id/attempts', authenticateToken, async (req, res) => {
    try {
      const exam = await one('SELECT * FROM exams WHERE id=$1', [req.params.id]);
      if (!exam) return res.status(404).json({ error: 'Exam not found' });
      const questions = await q('SELECT * FROM exam_questions WHERE exam_id=$1 ORDER BY position ASC, id ASC', [exam.id]);
      const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
      let score = 0; let total = 0;
      const detail = questions.map((item, i) => {
        total += toNum(item.points, 1);
        const correct = Number(answers[i]) === Number(item.answer);
        if (correct) score += toNum(item.points, 1);
        return { question_id: item.id, correct, answer: item.answer, explanation: item.explanation };
      });
      const row = await one('INSERT INTO exam_attempts (exam_id,user_id,answers,score,total,feedback) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
        [exam.id, req.user.id, JSON.stringify(answers), score, total, JSON.stringify({ questions: detail })]);
      await awardPoints(pool, req.user.id, Math.max(1, Math.round((score / Math.max(1, total)) * 30)), 'exam');
      res.json({ ...row, detail });
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/exams/:id/attempts', authenticateToken, async (req, res) => {
    try {
      const exam = await one('SELECT * FROM exams WHERE id=$1', [req.params.id]);
      if (!exam) return res.status(404).json({ error: 'Exam not found' });
      const all = req.user.role === 'admin' || String(exam.created_by) === String(req.user.id);
      const rows = all
        ? await q('SELECT a.*, u.name AS user_name FROM exam_attempts a JOIN users u ON a.user_id=u.id WHERE a.exam_id=$1 ORDER BY a.created_at DESC', [exam.id])
        : await q('SELECT * FROM exam_attempts WHERE exam_id=$1 AND user_id=$2 ORDER BY created_at DESC', [exam.id, req.user.id]);
      res.json(rows);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Progress dashboard ─────────────────────────────────────────────────────
  app.get('/api/progress/:userId', authenticateToken, async (req, res) => {
    try {
      if (!(await canViewUser(req, req.params.userId))) return res.status(403).json({ error: 'Not authorized' });
      res.json(await buildProgress(pool, req.params.userId));
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });

  // ── Instant / on-demand tutoring ───────────────────────────────────────────
  app.put('/api/tutor/availability-now', authenticateToken, async (req, res) => {
    try {
      if (req.user.role !== 'tutor' && req.user.role !== 'admin') return res.status(403).json({ error: 'Tutor access required' });
      const t = await getTutorByUserId(req.user.id);
      if (!t) return res.status(404).json({ error: 'Tutor profile not found' });
      const available = req.body.available !== false;
      const minutes = Math.max(15, Math.min(480, toNum(req.body.minutes, 60)));
      await pool.query("UPDATE tutors SET is_available_now=$1, available_until=CASE WHEN $1 THEN NOW() + ($2 || ' minutes')::interval ELSE NULL END WHERE id=$3",
        [available, minutes, t.id]);
      res.json({ success: true, available });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/instant/available-tutors', authenticateToken, async (req, res) => {
    try {
      const subject = String(req.query.subject || '').trim();
      const rows = await q(`SELECT id,name,email,subject,headline,hourly_rate,currency,avatar_url,rating_avg,rating_count,is_super_tutor,is_verified,available_until
        FROM tutors WHERE status='active' AND is_available_now=TRUE AND (available_until IS NULL OR available_until > NOW())
        AND ($1='' OR subject ILIKE '%' || $1 || '%' OR specialties ILIKE '%' || $1 || '%') ORDER BY rating_avg DESC LIMIT 30`, [subject]);
      res.json(rows);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/instant/requests', authenticateToken, async (req, res) => {
    try {
      const subject = String(req.body.subject || '').trim();
      if (!subject) return res.status(400).json({ error: 'Subject is required' });
      const row = await one(`INSERT INTO instant_requests (student_user_id,subject,note,expires_at)
        VALUES ($1,$2,$3,NOW() + INTERVAL '30 minutes') RETURNING *`, [req.user.id, subject, req.body.note || '']);
      res.json(row);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/instant/requests', authenticateToken, async (req, res) => {
    try {
      let rows;
      if (req.user.role === 'admin') rows = await q(`SELECT r.*, u.name AS student_name, t.name AS tutor_name FROM instant_requests r
        LEFT JOIN users u ON r.student_user_id=u.id LEFT JOIN tutors t ON r.tutor_id=t.id ORDER BY r.created_at DESC LIMIT 100`);
      else if (req.user.role === 'tutor') {
        const t = await getTutorByUserId(req.user.id);
        rows = await q(`SELECT r.*, u.name AS student_name FROM instant_requests r JOIN users u ON r.student_user_id=u.id
          WHERE (r.tutor_id=$1 OR r.status='pending') AND r.expires_at > NOW() ORDER BY r.created_at DESC`, [t?.id || 0]);
      } else {
        rows = await q('SELECT * FROM instant_requests WHERE student_user_id=$1 ORDER BY created_at DESC LIMIT 50', [req.user.id]);
      }
      res.json(rows);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/instant/requests/:id/accept', authenticateToken, async (req, res) => {
    try {
      if (req.user.role !== 'tutor' && req.user.role !== 'admin') return res.status(403).json({ error: 'Tutor access required' });
      const t = await getTutorByUserId(req.user.id);
      if (!t) return res.status(404).json({ error: 'Tutor profile not found' });
      const r = await one("SELECT * FROM instant_requests WHERE id=$1 AND status='pending' AND expires_at > NOW()", [req.params.id]);
      if (!r) return res.status(404).json({ error: 'Request is no longer available' });
      const student = await one('SELECT * FROM users WHERE id=$1', [r.student_user_id]);
      const learner = await getOrCreateLearnerForUser(student);
      const when = new Date(Date.now() + 15 * 60000);
      if (await hasSessionConflict(t.id, learner.id, when, 30)) return res.status(409).json({ error: 'You already have a session at this time' });
      const session = await one(`INSERT INTO sessions (tutor_id,learner_id,session_date,duration,subject,notes,status,student_user_id,tutor_user_id,session_type,price)
        VALUES ($1,$2,$3,$4,$5,'Instant session','scheduled',$6,$7,'instant',$8) RETURNING *`,
        [t.id, learner.id, when, 30, r.subject, r.student_user_id, req.user.id, toNum(t.hourly_rate) / 2]);
      await pool.query("UPDATE instant_requests SET status='accepted', tutor_id=$1, session_id=$2, accepted_at=NOW() WHERE id=$3", [t.id, session.id, r.id]);
      await pool.query('INSERT INTO conversations (student_user_id,tutor_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [r.student_user_id, t.id]);
      await pushToUser(r.student_user_id, 'Tutor found', `${t.name} accepted your ${r.subject} request.`).catch(() => {});
      await awardPoints(pool, r.student_user_id, 5, 'instant request');
      res.json(session);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/instant/requests/:id/cancel', authenticateToken, async (req, res) => {
    try {
      const r = await one('SELECT * FROM instant_requests WHERE id=$1', [req.params.id]);
      if (!r) return res.status(404).json({ error: 'Request not found' });
      if (String(r.student_user_id) !== String(req.user.id) && req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized' });
      await pool.query("UPDATE instant_requests SET status='cancelled' WHERE id=$1", [r.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Group classes / cohorts ────────────────────────────────────────────────
  async function classSummary(c) {
    const enrolled = await one("SELECT COUNT(*) AS count FROM group_enrollments WHERE class_id=$1 AND status='active'", [c.id]);
    const waiting = await one("SELECT COUNT(*) AS count FROM group_waitlist WHERE class_id=$1", [c.id]);
    return { ...c, enrolled_count: Number(enrolled?.count || 0), waitlist_count: Number(waiting?.count || 0), seats_left: Math.max(0, toNum(c.capacity, 6) - Number(enrolled?.count || 0)) };
  }
  app.get('/api/group-classes', async (req, res) => {
    try {
      const rows = await q(`SELECT g.*, t.name AS tutor_name, t.avatar_url AS tutor_avatar FROM group_classes g
        LEFT JOIN tutors t ON g.tutor_id=t.id WHERE g.status IN ('scheduled','live') ORDER BY g.start_at ASC LIMIT 100`);
      res.json(await Promise.all(rows.map(classSummary)));
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/group-classes/mine', authenticateToken, async (req, res) => {
    try {
      const rows = await q(`SELECT g.*, ge.status AS enrollment_status, ge.payment_status FROM group_enrollments ge
        JOIN group_classes g ON ge.class_id=g.id WHERE ge.user_id=$1 ORDER BY g.start_at ASC`, [req.user.id]);
      const wait = await q(`SELECT g.*, 'waitlisted' AS enrollment_status FROM group_waitlist w JOIN group_classes g ON w.class_id=g.id WHERE w.user_id=$1 ORDER BY g.start_at ASC`, [req.user.id]);
      res.json([...rows, ...wait]);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/group-classes/:id', async (req, res) => {
    try {
      const c = await one('SELECT g.*, t.name AS tutor_name, t.avatar_url AS tutor_avatar, t.bio AS tutor_bio FROM group_classes g LEFT JOIN tutors t ON g.tutor_id=t.id WHERE g.id=$1', [req.params.id]);
      if (!c) return res.status(404).json({ error: 'Class not found' });
      res.json(await classSummary(c));
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/group-classes', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const b = req.body;
      if (!b.title || !b.subject || !b.start_at) return res.status(400).json({ error: 'title, subject and start_at are required' });
      const t = req.user.role === 'admin' && b.tutor_id ? await one('SELECT * FROM tutors WHERE id=$1', [b.tutor_id]) : await getTutorByUserId(req.user.id);
      const row = await one(`INSERT INTO group_classes (tutor_id,tutor_user_id,title,subject,description,level,capacity,price_per_seat,currency,start_at,duration,meeting_url)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [t?.id || null, req.user.id, b.title, b.subject, b.description || '', b.level || '', toNum(b.capacity, 6), toNum(b.price_per_seat), b.currency || 'RWF', b.start_at, toNum(b.duration, 60), b.meeting_url || '']);
      res.json(row);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/group-classes/:id', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const c = await one('SELECT * FROM group_classes WHERE id=$1', [req.params.id]);
      if (!c) return res.status(404).json({ error: 'Class not found' });
      if (req.user.role !== 'admin' && String(c.tutor_user_id) !== String(req.user.id)) return res.status(403).json({ error: 'Not authorized' });
      const b = req.body;
      await pool.query(`UPDATE group_classes SET title=COALESCE($1,title),subject=COALESCE($2,subject),description=COALESCE($3,description),
        level=COALESCE($4,level),capacity=COALESCE($5,capacity),price_per_seat=COALESCE($6,price_per_seat),currency=COALESCE($7,currency),
        start_at=COALESCE($8,start_at),duration=COALESCE($9,duration),meeting_url=COALESCE($10,meeting_url),status=COALESCE($11,status) WHERE id=$12`,
        [b.title, b.subject, b.description, b.level, b.capacity, b.price_per_seat, b.currency, b.start_at, b.duration, b.meeting_url, b.status, c.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.delete('/api/group-classes/:id', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const c = await one('SELECT * FROM group_classes WHERE id=$1', [req.params.id]);
      if (!c) return res.status(404).json({ error: 'Class not found' });
      const isOwnerTutor = String(c.tutor_user_id) === String(req.user.id);
      if (!isOwnerTutor && !isSuperAdmin(req.user)) return res.status(403).json({ error: 'Not authorized' });
      await pool.query("UPDATE group_classes SET status='cancelled' WHERE id=$1", [c.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/group-classes/:id/enroll', authenticateToken, async (req, res) => {
    try {
      const c = await one('SELECT * FROM group_classes WHERE id=$1', [req.params.id]);
      if (!c || c.status === 'cancelled') return res.status(404).json({ error: 'Class not found' });
      const summary = await classSummary(c);
      if (summary.seats_left <= 0) {
        await pool.query('INSERT INTO group_waitlist (class_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [c.id, req.user.id]);
        return res.json({ waitlisted: true, message: 'Class is full; you were added to the waitlist.' });
      }
      const paymentStatus = toNum(c.price_per_seat) > 0 ? 'pending' : 'paid';
      await pool.query(`INSERT INTO group_enrollments (class_id,user_id,status,payment_status) VALUES ($1,$2,'active',$3)
        ON CONFLICT (class_id,user_id) DO UPDATE SET status='active'`, [c.id, req.user.id, paymentStatus]);
      await pool.query('DELETE FROM group_waitlist WHERE class_id=$1 AND user_id=$2', [c.id, req.user.id]);
      await awardPoints(pool, req.user.id, 5, 'group class');
      res.json({ success: true, payment_required: paymentStatus !== 'paid' });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.delete('/api/group-classes/:id/enroll', authenticateToken, async (req, res) => {
    try {
      await pool.query("UPDATE group_enrollments SET status='cancelled' WHERE class_id=$1 AND user_id=$2", [req.params.id, req.user.id]);
      await pool.query('DELETE FROM group_waitlist WHERE class_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
      const next = await one('SELECT * FROM group_waitlist WHERE class_id=$1 ORDER BY created_at ASC LIMIT 1', [req.params.id]);
      if (next) {
        await pool.query("UPDATE group_enrollments SET status='active', payment_status='pending' WHERE class_id=$1 AND user_id=$2", [req.params.id, next.user_id]);
        await pool.query('DELETE FROM group_waitlist WHERE id=$1', [next.id]);
        await pool.query("INSERT INTO group_enrollments (class_id,user_id,status,payment_status) VALUES ($1,$2,'active','pending') ON CONFLICT DO NOTHING", [req.params.id, next.user_id]);
      }
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Smart matching & trial replacement ─────────────────────────────────────
  app.get('/api/matching/profile', authenticateToken, async (req, res) => {
    try { res.json(await one('SELECT * FROM matching_profiles WHERE user_id=$1', [req.user.id]) || null); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/matching/profile', authenticateToken, async (req, res) => {
    try {
      const b = req.body;
      const row = await one(`INSERT INTO matching_profiles (user_id,subject,level,goals,learning_style,budget,availability,updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
        ON CONFLICT (user_id) DO UPDATE SET subject=EXCLUDED.subject,level=EXCLUDED.level,goals=EXCLUDED.goals,
          learning_style=EXCLUDED.learning_style,budget=EXCLUDED.budget,availability=EXCLUDED.availability,updated_at=NOW() RETURNING *`,
        [req.user.id, b.subject || '', b.level || '', b.goals || '', b.learning_style || '', toNum(b.budget, 0) || null, b.availability || '']);
      if (b.goals) await pool.query('UPDATE users SET learning_goals=$1 WHERE id=$2', [b.goals, req.user.id]);
      if (b.level) await pool.query('UPDATE users SET level=$1 WHERE id=$2', [b.level, req.user.id]);
      res.json(row);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/matching/recommendations', authenticateToken, async (req, res) => {
    try {
      const profile = await one('SELECT * FROM matching_profiles WHERE user_id=$1', [req.user.id]);
      const user = await one('SELECT level,learning_goals FROM users WHERE id=$1', [req.user.id]);
      const subject = profile?.subject || String(req.query.subject || '');
      const level = profile?.level || user?.level || '';
      const budget = toNum(profile?.budget, 0);
      const rows = await q("SELECT * FROM tutors WHERE status='active' LIMIT 200");
      const scored = rows.map(t => {
        let score = 0; const reasons = [];
        if (subject && `${t.subject} ${t.specialties || ''}`.toLowerCase().includes(subject.toLowerCase())) { score += 45; reasons.push('Subject match'); }
        if (t.is_verified) { score += 12; reasons.push('Verified tutor'); }
        if (t.is_super_tutor) { score += 8; reasons.push('Super tutor'); }
        score += Math.min(20, toNum(t.rating_avg) * 4);
        if (toNum(t.rating_count) > 0) reasons.push(`${toNum(t.rating_avg).toFixed(1)}★ from ${t.rating_count} reviews`);
        if (budget > 0) {
          if (toNum(t.hourly_rate) <= budget) { score += 15; reasons.push('Within budget'); }
          else score -= Math.min(20, Math.round((toNum(t.hourly_rate) - budget) / Math.max(1, budget) * 20));
        }
        if (level && `${t.subject} ${t.specialties || ''}`.toLowerCase().includes(level.toLowerCase())) { score += 5; reasons.push('Level fit'); }
        if (!subject) score += Math.min(10, toNum(t.lessons_completed) / 10);
        return { ...t, languages: parseJSON(t.languages, []), specialties: parseJSON(t.specialties, []), match_score: Math.max(0, Math.min(100, Math.round(score))), reasons };
      }).sort((a, b) => b.match_score - a.match_score).slice(0, 12);
      res.json(scored);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/trials/:id/replace', authenticateToken, async (req, res) => {
    try {
      const s = await one('SELECT * FROM sessions WHERE id=$1', [req.params.id]);
      if (!s) return res.status(404).json({ error: 'Trial session not found' });
      if (s.session_type !== 'trial') return res.status(400).json({ error: 'Only trial sessions can be replaced' });
      if (String(s.student_user_id) !== String(req.user.id) && req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized' });
      const used = await one('SELECT COUNT(*) AS count FROM trial_replacements WHERE user_id=$1', [req.user.id]);
      if (Number(used.count) >= 2) return res.status(400).json({ error: 'You have used your 2 free trial replacements' });
      const tutor = await one('SELECT * FROM tutors WHERE id=$1', [s.tutor_id]);
      const alt = await one("SELECT * FROM tutors WHERE status='active' AND subject ILIKE '%' || $1 || '%' AND id<>$2 ORDER BY rating_avg DESC LIMIT 1", [tutor?.subject || s.subject || '', s.tutor_id]);
      if (!alt) return res.status(404).json({ error: 'No alternative tutor available for this subject' });
      const when = new Date(Date.now() + 3 * 24 * 3600 * 1000);
      if (await hasSessionConflict(alt.id, s.learner_id, when, s.duration)) return res.status(409).json({ error: 'Alternative tutor is booked at that time; try again shortly' });
      const created = await one(`INSERT INTO sessions (tutor_id,learner_id,session_date,duration,subject,notes,status,student_user_id,tutor_user_id,session_type,price)
        VALUES ($1,$2,$3,$4,$5,'Replacement trial','scheduled',$6,$7,'trial',$8) RETURNING *`,
        [alt.id, s.learner_id, when, s.duration || 25, s.subject, s.student_user_id, alt.user_id || null, toNum(alt.trial_price)]);
      await pool.query("UPDATE sessions SET status='rescheduled', cancel_reason='Replaced trial' WHERE id=$1", [s.id]);
      await pool.query('INSERT INTO trial_replacements (original_session_id,new_session_id,user_id,reason) VALUES ($1,$2,$3,$4)', [s.id, created.id, req.user.id, req.body.reason || '']);
      res.json(created);
    } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
  });

  // ── Gamification ───────────────────────────────────────────────────────────
  app.get('/api/gamification/me', authenticateToken, async (req, res) => {
    try {
      const stats = await one('SELECT * FROM user_points WHERE user_id=$1', [req.user.id]) || { points: 0, streak: 0, level: 1 };
      const badges = await q(`SELECT b.code,b.name,b.description,b.icon,ub.earned_at FROM user_badges ub JOIN badges b ON ub.badge_id=b.id WHERE ub.user_id=$1 ORDER BY ub.earned_at DESC`, [req.user.id]);
      const nextBadge = await one('SELECT code,name,threshold FROM badges WHERE threshold > $1 ORDER BY threshold ASC LIMIT 1', [stats.points || 0]);
      const rank = await one('SELECT COUNT(*)+1 AS rank FROM user_points WHERE points > $1', [stats.points || 0]);
      res.json({ ...stats, badges, nextBadge, rank: Number(rank?.rank || 1) });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/gamification/leaderboard', authenticateToken, async (req, res) => {
    try { res.json(await q(`SELECT up.user_id,u.name,u.role,up.points,up.streak,up.level FROM user_points up JOIN users u ON up.user_id=u.id ORDER BY up.points DESC LIMIT 25`)); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/certificates', authenticateToken, async (req, res) => {
    try { res.json(await q('SELECT * FROM certificates WHERE user_id=$1 ORDER BY issued_at DESC', [req.user.id])); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/certificates', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const userId = req.body.user_id || req.user.id;
      const row = await one('INSERT INTO certificates (user_id,title,level,issued_by) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id,title) DO UPDATE SET level=EXCLUDED.level RETURNING *',
        [userId, req.body.title || 'MENYA Certificate', req.body.level || '', req.user.id]);
      res.json(row);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Community: questions, writing corrections, study groups ────────────────
  app.get('/api/community/posts', authenticateToken, async (req, res) => {
    try {
      const type = String(req.query.type || '').trim();
      const subject = String(req.query.subject || '').trim();
      const search = String(req.query.q || '').trim();
      const rows = await q(`SELECT p.*, u.name AS author_name, u.role AS author_role,
        (SELECT COUNT(*) FROM community_comments WHERE post_id=p.id) AS comment_count
        FROM community_posts p JOIN users u ON p.user_id=u.id
        WHERE p.status='published'
          AND ($1='' OR p.type=$1) AND ($2='' OR p.subject ILIKE '%' || $2 || '%')
          AND ($3='' OR p.title ILIKE '%' || $3 || '%' OR p.body ILIKE '%' || $3 || '%')
        ORDER BY p.is_pinned DESC, p.created_at DESC LIMIT 100`, [type, subject, search]);
      res.json(rows);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/community/posts/:id', authenticateToken, async (req, res) => {
    try {
      const post = await one(`SELECT p.*, u.name AS author_name, u.role AS author_role FROM community_posts p JOIN users u ON p.user_id=u.id WHERE p.id=$1`, [req.params.id]);
      if (!post) return res.status(404).json({ error: 'Post not found' });
      const comments = await q(`SELECT c.*, u.name AS author_name, u.role AS author_role FROM community_comments c JOIN users u ON c.user_id=u.id WHERE c.post_id=$1 ORDER BY c.created_at ASC`, [post.id]);
      res.json({ ...post, comments });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/community/posts', authenticateToken, async (req, res) => {
    try {
      const b = req.body;
      if (!b.title || !b.body) return res.status(400).json({ error: 'Title and body are required' });
      const type = ['question', 'writing', 'study_group', 'discussion'].includes(b.type) ? b.type : 'question';
      const row = await one('INSERT INTO community_posts (user_id,type,title,body,subject) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [req.user.id, type, b.title, b.body, b.subject || '']);
      await awardPoints(pool, req.user.id, 5, 'community post');
      res.json(row);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/community/posts/:id', authenticateToken, async (req, res) => {
    try {
      const p = await one('SELECT * FROM community_posts WHERE id=$1', [req.params.id]);
      if (!p) return res.status(404).json({ error: 'Post not found' });
      if (String(p.user_id) !== String(req.user.id) && req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized' });
      const isAdmin = req.user.role === 'admin';
      const status = isAdmin && typeof req.body.status === 'string' ? req.body.status : null;
      const isPinned = isAdmin && typeof req.body.is_pinned === 'boolean' ? req.body.is_pinned : null;
      await pool.query('UPDATE community_posts SET title=COALESCE($1,title),body=COALESCE($2,body),subject=COALESCE($3,subject),status=COALESCE($4,status),is_pinned=COALESCE($5,is_pinned),updated_at=NOW() WHERE id=$6',
        [req.body.title, req.body.body, req.body.subject, status, isPinned, p.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.delete('/api/community/posts/:id', authenticateToken, async (req, res) => {
    try {
      const p = await one('SELECT * FROM community_posts WHERE id=$1', [req.params.id]);
      if (!p) return res.status(404).json({ error: 'Post not found' });
      const isAuthor = String(p.user_id) === String(req.user.id);
      if (!isAuthor && !isSuperAdmin(req.user)) return res.status(403).json({ error: 'Not authorized' });
      await pool.query('DELETE FROM community_posts WHERE id=$1', [p.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/community/posts/:id/comments', authenticateToken, async (req, res) => {
    try {
      const p = await one('SELECT * FROM community_posts WHERE id=$1', [req.params.id]);
      if (!p) return res.status(404).json({ error: 'Post not found' });
      if (!req.body.body) return res.status(400).json({ error: 'Comment body is required' });
      const row = await one('INSERT INTO community_comments (post_id,user_id,body,is_correction) VALUES ($1,$2,$3,$4) RETURNING *',
        [p.id, req.user.id, req.body.body, Boolean(req.body.is_correction)]);
      await awardPoints(pool, req.user.id, req.body.is_correction ? 8 : 3, 'community comment');
      if (String(p.user_id) !== String(req.user.id)) await pushToUser(p.user_id, 'New reply', `Someone replied to "${p.title}"`).catch(() => {});
      res.json(row);
    } catch { res.status(500).json({ error: 'Server error' }); }
  });

  // ── Review upgrades (tutor replies + moderation) ───────────────────────────
  app.post('/api/tutors/:id/reviews/:reviewId/reply', authenticateToken, tutorOrAdminOnly, async (req, res) => {
    try {
      const t = await getTutorByUserId(req.user.id);
      if (req.user.role !== 'admin' && (!t || String(t.id) !== String(req.params.id))) return res.status(403).json({ error: 'Not authorized' });
      const review = await one('SELECT * FROM tutor_reviews WHERE id=$1 AND tutor_id=$2', [req.params.reviewId, req.params.id]);
      if (!review) return res.status(404).json({ error: 'Review not found' });
      await pool.query('UPDATE tutor_reviews SET tutor_reply=$1 WHERE id=$2', [String(req.body.reply || '').slice(0, 2000), review.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/admin/reviews/:id', authenticateToken, adminOnly, async (req, res) => {
    try {
      const status = ['published', 'hidden', 'flagged'].includes(req.body.status) ? req.body.status : 'published';
      await pool.query('UPDATE tutor_reviews SET status=$1 WHERE id=$2', [status, req.params.id]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Server error' }); }
  });
  app.get('/api/admin/reviews', authenticateToken, adminOnly, async (req, res) => {
    try { res.json(await q(`SELECT r.*, u.name AS student_name, t.name AS tutor_name FROM tutor_reviews r
      JOIN users u ON r.student_user_id=u.id JOIN tutors t ON r.tutor_id=t.id ORDER BY r.created_at DESC LIMIT 200`)); }
    catch { res.status(500).json({ error: 'Server error' }); }
  });
}

function startReminderScheduler(pool, sendMail) {
  if (process.env.DISABLE_REMINDERS === '1') return null;
  const tick = async () => {
    try {
      const { rows: sessions } = await pool.query(`SELECT s.*, t.name AS tutor_name, t.user_id AS tutor_user_id,
        lu.email AS student_email, lu.phone AS student_phone, lu.notification_channels AS student_channels,
        tu.email AS tutor_email, tu.phone AS tutor_phone, tu.notification_channels AS tutor_channels
        FROM sessions s JOIN tutors t ON s.tutor_id=t.id
        LEFT JOIN users lu ON s.student_user_id=lu.id
        LEFT JOIN users tu ON t.user_id=tu.id
        WHERE s.status='scheduled' AND s.session_date > NOW() AND s.session_date < NOW() + INTERVAL '25 hours'`);
      for (const s of sessions) {
        const participants = [
          { id: s.student_user_id, email: s.student_email, phone: s.student_phone, channels: s.student_channels || 'email' },
          { id: s.tutor_user_id, email: s.tutor_email, phone: s.tutor_phone, channels: s.tutor_channels || 'email' },
        ].filter(p => p.id);
        const sessionMs = new Date(s.session_date).getTime();
        for (const p of participants) {
          for (const hours of [24, 1]) {
            const sendAt = new Date(sessionMs - hours * 3600 * 1000);
            if (sendAt.getTime() > Date.now()) continue;
            if (sessionMs <= Date.now()) continue;
            const when = new Date(s.session_date).toLocaleString('en-GB', { timeZone: 'UTC' }) + ' UTC';
            const subject = `MENYA lesson reminder (${hours}h)`;
            const body = `Reminder: your ${s.subject} lesson is at ${when}. Join from your MENYA dashboard.`;
            const channels = String(p.channels || 'email').split(',').map(c => c.trim()).filter(Boolean);
            if (channels.includes('email') && p.email) {
              const key = `email-${hours}h`;
              const exists = await pool.query('SELECT 1 FROM reminders WHERE session_id=$1 AND user_id=$2 AND channel=$3', [s.id, p.id, key]);
              if (!exists.rows.length) {
                const ins = await pool.query("INSERT INTO reminders (session_id,user_id,channel,send_at,status) VALUES ($1,$2,$3,$4,'pending') ON CONFLICT DO NOTHING RETURNING id", [s.id, p.id, key, sendAt]);
                if (ins.rows.length) {
                  let status = 'sent';
                  try { await sendMail(p.email, subject, body); } catch { status = 'error'; }
                  await pool.query('UPDATE reminders SET status=$1, sent_at=NOW() WHERE id=$2', [status, ins.rows[0].id]);
                }
              }
            }
            if (channels.includes('sms') && p.phone) {
              const key = `sms-${hours}h`;
              const exists = await pool.query('SELECT 1 FROM reminders WHERE session_id=$1 AND user_id=$2 AND channel=$3', [s.id, p.id, key]);
              if (!exists.rows.length) {
                const ins = await pool.query("INSERT INTO reminders (session_id,user_id,channel,send_at,status) VALUES ($1,$2,$3,$4,'pending') ON CONFLICT DO NOTHING RETURNING id", [s.id, p.id, key, sendAt]);
                if (ins.rows.length) {
                  const out = await external.sendSms({ to: p.phone, body }).catch(() => ({ sent: false }));
                  await pool.query('UPDATE reminders SET status=$1, sent_at=NOW() WHERE id=$2', [out.sent ? 'sent' : 'dev', ins.rows[0].id]);
                }
              }
            }
            if (channels.includes('whatsapp') && p.phone) {
              const key = `whatsapp-${hours}h`;
              const exists = await pool.query('SELECT 1 FROM reminders WHERE session_id=$1 AND user_id=$2 AND channel=$3', [s.id, p.id, key]);
              if (!exists.rows.length) {
                const ins = await pool.query("INSERT INTO reminders (session_id,user_id,channel,send_at,status) VALUES ($1,$2,$3,$4,'pending') ON CONFLICT DO NOTHING RETURNING id", [s.id, p.id, key, sendAt]);
                if (ins.rows.length) {
                  const out = await external.sendWhatsApp({ to: p.phone, body }).catch(() => ({ sent: false }));
                  await pool.query('UPDATE reminders SET status=$1, sent_at=NOW() WHERE id=$2', [out.sent ? 'sent' : 'dev', ins.rows[0].id]);
                }
              }
            }
          }
        }
      }
    } catch (err) {
      console.error('Reminder scheduler error:', err.message);
    }
  };
  tick();
  const timer = setInterval(tick, 60 * 1000);
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = register;
module.exports.register = register;
module.exports.initExtendedSchema = initExtendedSchema;
module.exports.awardPoints = awardPoints;
module.exports.buildProgress = buildProgress;
module.exports.startReminderScheduler = startReminderScheduler;
